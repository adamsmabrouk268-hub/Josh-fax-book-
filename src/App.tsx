import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BookOpen,
  BotMessageSquare,
  CalendarDays,
  Clock,
  LogIn,
  LogOut,
  PlusSquare,
} from 'lucide-react';
import { CalendarTab } from './components/CalendarTab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { JkAssistantTab } from './components/JkAssistantTab';
import { JournalTab } from './components/JournalTab';
import { LogTradeTab } from './components/LogTradeTab';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { TradeDetailModal } from './components/TradeDetailModal';
import { createInitialJkMessages } from './data/seedTrades';
import {
  getCurrentUgandaSession,
  getUgandaDateParts,
  type UgandaDateParts,
} from './utils/ugandaTime';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import type { AppTab, JkChatMessage, TradeRecord } from './types/trading';

const LOCAL_TRADES_KEY = 'josh_fx_book_trades_v1';
const LOCAL_JK_KEY = 'josh_fx_book_jk_v1';

function createSafeDocId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${random}`;
}

function loadLocalTrades(): TradeRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_TRADES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is TradeRecord =>
            Boolean(item && typeof item.id === 'string' && !item.id.startsWith('seed-'))
        );
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function loadLocalJkMessages(): JkChatMessage[] {
  try {
    const raw = localStorage.getItem(LOCAL_JK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return createInitialJkMessages();
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('journal');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [trades, setTrades] = useState<TradeRecord[]>(loadLocalTrades);
  const [jkMessages, setJkMessages] = useState<JkChatMessage[]>(loadLocalJkMessages);
  const [selectedTrade, setSelectedTrade] = useState<TradeRecord | null>(null);
  const [editingTrade, setEditingTrade] = useState<TradeRecord | null>(null);
  const [ugandaClock, setUgandaClock] = useState<{
    parts: UgandaDateParts;
    session: string;
  }>(() => {
    const now = new Date();
    return {
      parts: getUgandaDateParts(now),
      session: getCurrentUgandaSession(now, 'XAUUSD'),
    };
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setUgandaClock({
        parts: getUgandaDateParts(now),
        session: getCurrentUgandaSession(now, 'XAUUSD'),
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Persist local mode state when signed out
  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LOCAL_TRADES_KEY, JSON.stringify(trades));
      } catch {
        // Ignore storage quota issues
      }
    }
  }, [trades, user]);

  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LOCAL_JK_KEY, JSON.stringify(jkMessages));
      } catch {
        // Ignore storage quota issues
      }
    }
  }, [jkMessages, user]);

  // Firestore Realtime Sync when signed in
  useEffect(() => {
    if (!authReady || !user) return;

    const tradesPath = `users/${user.uid}/trades`;
    const tradesQuery = query(
      collection(db, tradesPath),
      where('userId', '==', user.uid),
      orderBy('dateTime', 'desc')
    );

    const unsubTrades = onSnapshot(
      tradesQuery,
      (snapshot) => {
        const docs: TradeRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId ?? user.uid),
            pair: String(data.pair ?? 'XAUUSD'),
            direction: data.direction === 'Sell' ? 'Sell' : 'Buy',
            entryPrice: Number(data.entryPrice ?? 0),
            stopLoss: Number(data.stopLoss ?? 0),
            takeProfit: Number(data.takeProfit ?? 0),
            lotSize: Number(data.lotSize ?? 0.1),
            riskReward: Number(data.riskReward ?? 0),
            dateTime: String(data.dateTime ?? ''),
            outcome: data.outcome ?? 'Win',
            pnl: Number(data.pnl ?? 0),
            session: data.session ?? 'New York Killzone',
            setupTag: data.setupTag ?? 'FVG',
            emotion: data.emotion ?? 'Calm',
            checklist: data.checklist ?? {
              htfAligned: true,
              liquiditySwept: true,
              zoneMitigated: true,
              riskManaged: true,
            },
            beforeScreenshot: data.beforeScreenshot,
            afterScreenshot: data.afterScreenshot,
            notes: data.notes,
          };
        });
        setTrades(docs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, tradesPath);
      }
    );

    const messagesPath = `users/${user.uid}/jkMessages`;
    const messagesQuery = query(
      collection(db, messagesPath),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'asc')
    );

    const unsubMessages = onSnapshot(
      messagesQuery,
      (snapshot) => {
        const docs: JkChatMessage[] = snapshot.docs.map((d) => {
          const data = d.data();
          const created =
            data.createdAt instanceof Timestamp
              ? data.createdAt.toMillis()
              : Date.now();
          return {
            id: d.id,
            userId: String(data.userId ?? user.uid),
            role: data.role === 'assistant' ? 'assistant' : 'user',
            text: String(data.text ?? ''),
            imageDataUrl: data.imageDataUrl,
            pairContext: data.pairContext,
            thinkingUsed: Boolean(data.thinkingUsed),
            createdAt: created,
          };
        });
        setJkMessages(docs.length > 0 ? docs : createInitialJkMessages());
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, messagesPath);
      }
    );

    return () => {
      unsubTrades();
      unsubMessages();
    };
  }, [authReady, user]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    try {
      await signOutUser();
      setTrades(loadLocalTrades());
      setJkMessages(loadLocalJkMessages());
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  const handleSaveTrade = async (
    payload: Omit<TradeRecord, 'id'>,
    existingId?: string
  ) => {
    if (user) {
      const colPath = `users/${user.uid}/trades`;
      const tradeId = existingId || createSafeDocId('trade');
      const docRef = doc(db, colPath, tradeId);

      const firestorePayload: Record<string, unknown> = {
        userId: user.uid,
        pair: payload.pair.slice(0, 20),
        direction: payload.direction,
        entryPrice: payload.entryPrice,
        stopLoss: payload.stopLoss,
        takeProfit: payload.takeProfit,
        lotSize: payload.lotSize,
        riskReward: payload.riskReward,
        dateTime: payload.dateTime.slice(0, 40),
        outcome: payload.outcome,
        pnl: payload.pnl,
        session: payload.session,
        setupTag: payload.setupTag,
        emotion: payload.emotion,
        checklist: payload.checklist,
        updatedAt: serverTimestamp(),
      };

      if (payload.beforeScreenshot && payload.beforeScreenshot.length <= 350000) {
        firestorePayload.beforeScreenshot = payload.beforeScreenshot;
      }
      if (payload.afterScreenshot && payload.afterScreenshot.length <= 350000) {
        firestorePayload.afterScreenshot = payload.afterScreenshot;
      }
      if (payload.notes) {
        firestorePayload.notes = payload.notes.slice(0, 2000);
      }

      if (existingId) {
        try {
          await updateDoc(docRef, firestorePayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `${colPath}/${tradeId}`);
        }
      } else {
        firestorePayload.createdAt = serverTimestamp();
        try {
          await setDoc(docRef, firestorePayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `${colPath}/${tradeId}`);
        }
      }
    } else {
      if (existingId) {
        setTrades((prev) =>
          prev.map((t) => (t.id === existingId ? { ...payload, id: existingId } : t))
        );
      } else {
        const newTrade: TradeRecord = {
          ...payload,
          id: createSafeDocId('trade'),
        };
        setTrades((prev) => [newTrade, ...prev]);
      }
    }

    setEditingTrade(null);
    setActiveTab('journal');
  };

  const handleDeleteTrade = async (tradeId: string) => {
    if (user) {
      const docPath = `users/${user.uid}/trades/${tradeId}`;
      try {
        await deleteDoc(doc(db, `users/${user.uid}/trades`, tradeId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    } else {
      setTrades((prev) => prev.filter((t) => t.id !== tradeId));
    }
  };

  const handleSendJkMessage = async (input: {
    text: string;
    imageDataUrl?: string;
    imageBase64?: string;
    mimeType?: string;
    pairContext: string;
    deepThinking: boolean;
  }) => {
    const userMessage: JkChatMessage = {
      id: createSafeDocId('msg'),
      role: 'user',
      text: input.text.slice(0, 25000),
      imageDataUrl: input.imageDataUrl,
      pairContext: input.pairContext,
      createdAt: Date.now(),
    };

    const nextThread = [...jkMessages, userMessage];
    if (!user) {
      setJkMessages(nextThread);
    } else {
      const colPath = `users/${user.uid}/jkMessages`;
      const userDoc: Record<string, unknown> = {
        userId: user.uid,
        role: 'user',
        text: userMessage.text,
        pairContext: input.pairContext.slice(0, 20),
        createdAt: serverTimestamp(),
      };
      if (input.imageDataUrl && input.imageDataUrl.length <= 350000) {
        userDoc.imageDataUrl = input.imageDataUrl;
      }
      try {
        await setDoc(doc(db, colPath, userMessage.id), userDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${colPath}/${userMessage.id}`);
      }
    }

    const historyForApi = nextThread.slice(-10).map((m, idx) => {
      const isLast = idx === nextThread.slice(-10).length - 1;
      let base64: string | undefined;
      let mimeType: string | undefined;
      if (isLast && input.imageBase64) {
        base64 = input.imageBase64;
        mimeType = input.mimeType;
      } else if (m.imageDataUrl && m.imageDataUrl.startsWith('data:')) {
        const [header, b64] = m.imageDataUrl.split(',');
        base64 = b64;
        const match = header.match(/data:(.*?);/);
        mimeType = match ? match[1] : 'image/jpeg';
      }
      return {
        role: m.role,
        text: m.text,
        imageBase64: base64,
        mimeType,
      };
    });

    const response = await fetch('/api/jk/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: historyForApi,
        pairFocus: input.pairContext,
        deepThinking: input.deepThinking,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'JK Assistant failed to respond.');
    }

    const assistantMessage: JkChatMessage = {
      id: createSafeDocId('msg'),
      role: 'assistant',
      text: String(data.text || '').slice(0, 25000),
      pairContext: input.pairContext,
      thinkingUsed: Boolean(data.thinkingUsed),
      createdAt: Date.now(),
    };

    if (!user) {
      setJkMessages((prev) => [...prev, assistantMessage]);
    } else {
      const colPath = `users/${user.uid}/jkMessages`;
      try {
        await setDoc(doc(db, colPath, assistantMessage.id), {
          userId: user.uid,
          role: 'assistant',
          text: assistantMessage.text,
          pairContext: input.pairContext.slice(0, 20),
          thinkingUsed: assistantMessage.thinkingUsed,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${colPath}/${assistantMessage.id}`);
      }
    }
  };

  const handleClearJkHistory = async () => {
    if (user) {
      const colPath = `users/${user.uid}/jkMessages`;
      const batch = writeBatch(db);
      for (const m of jkMessages) {
        if (!m.id.startsWith('jk-welcome')) {
          batch.delete(doc(db, colPath, m.id));
        }
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, colPath);
      }
    } else {
      setJkMessages(createInitialJkMessages());
    }
  };

  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'journal', label: 'Journal', icon: BookOpen },
    { id: 'log', label: 'Log Trade', icon: PlusSquare },
    { id: 'jk', label: 'JK Assistant', icon: BotMessageSquare },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  ];

  return (
    <div className="min-h-screen bg-[#090E1A] text-slate-50 flex flex-col">
      {/* Compact Top Bar */}
      <header className="sticky top-0 z-30 h-12 pt-safe bg-[#090E1A]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt="Josh FX Book icon"
              className="w-7 h-7 rounded-lg shrink-0"
            />
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              Josh FX Book
            </span>
          </div>

          <nav
            aria-label="Desktop navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id !== 'log') {
                      setEditingTrade(null);
                    }
                    setActiveTab(item.id);
                  }}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-emerald-400 text-white font-semibold'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                title={`Signed in as ${user.email ?? 'Trader'}`}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#111827] border border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[90px] sm:max-w-[140px] truncate text-emerald-400">
                  {user.displayName?.split(' ')[0] || 'Synced'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#111827] border border-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:border-emerald-500/50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-emerald-400" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {authError && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3">
          <div role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-300">
            {authError}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-24">
        {/* Live Uganda Time (EAT / UTC+3) Bar */}
        <div
          data-testid="uganda-clock-bar"
          className="mb-4 rounded-xl bg-[#111827] border border-slate-800/80 px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-semibold text-slate-200 truncate">
              Kampala, Uganda
            </span>
            <span className="hidden sm:inline text-slate-500">·</span>
            <span className="hidden sm:inline text-slate-400 truncate">
              {ugandaClock.parts.displayDate}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
            <span className="text-[11px] font-sans font-medium text-emerald-400 hidden xs:inline sm:inline">
              {ugandaClock.session}
            </span>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
              |
            </span>
            <span
              data-testid="uganda-time-value"
              className="font-bold text-white tracking-tight whitespace-nowrap"
            >
              {ugandaClock.parts.time24} EAT
            </span>
          </div>
        </div>

        {activeTab === 'journal' && (
          <JournalTab
            trades={trades}
            onSelectTrade={(t) => setSelectedTrade(t)}
            onGoToLogTrade={() => {
              setEditingTrade(null);
              setActiveTab('log');
            }}
          />
        )}

        {activeTab === 'log' && (
          <LogTradeTab
            editingTrade={editingTrade}
            onCancelEdit={() => {
              setEditingTrade(null);
              setActiveTab('journal');
            }}
            onSaveTrade={handleSaveTrade}
          />
        )}

        {activeTab === 'jk' && (
          <JkAssistantTab
            messages={jkMessages}
            onSendMessage={handleSendJkMessage}
            onClearHistory={handleClearJkHistory}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarTab
            trades={trades}
            onSelectTrade={(t) => setSelectedTrade(t)}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation Bar (Mobile-first) */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D1322]/95 backdrop-blur-md border-t border-slate-800/90 pb-safe"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-4 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== 'log') {
                    setEditingTrade(null);
                  }
                  setActiveTab(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 whitespace-nowrap shrink-0 ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold tracking-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Trade Detail Modal */}
      <TradeDetailModal
        trade={selectedTrade}
        onClose={() => setSelectedTrade(null)}
        onEdit={(trade) => {
          setSelectedTrade(null);
          setEditingTrade(trade);
          setActiveTab('log');
        }}
        onDelete={handleDeleteTrade}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
