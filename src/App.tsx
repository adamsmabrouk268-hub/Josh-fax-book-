import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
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
  Menu,
  PlusSquare,
} from 'lucide-react';
import { CalendarTab } from './components/CalendarTab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ImageLightbox, type LightboxImage } from './components/ImageLightbox';
import { JkAssistantTab } from './components/JkAssistantTab';
import { JournalTab } from './components/JournalTab';
import { LogTradeTab } from './components/LogTradeTab';
import { OfflineIndicator } from './components/PWAInstallButton';
import { getUserInitials, SideDrawer } from './components/SideDrawer';
import { TradeDetailModal } from './components/TradeDetailModal';
import { createInitialJkMessages } from './data/seedTrades';
import { detectPairFromPrompt } from './utils/jkSetupParser';
import {
  getUgandaDateKey,
  getUgandaDateParts,
  getUgandaKillzoneStatus,
  type UgandaDateParts,
  type UgandaKillzoneInfo,
} from './utils/ugandaTime';
import {
  calculateConfluenceScore,
  evaluateDailyLossGuard,
} from './utils/tradingMath';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import type {
  AppTab,
  DailyBiasNote,
  JkChatMessage,
  JkSetupHandoff,
  RiskGuardSettings,
  TradeRecord,
} from './types/trading';

const LOCAL_TRADES_KEY = 'josh_fx_book_trades_v1';
const LOCAL_JK_KEY = 'josh_fx_book_jk_v1';
const LOCAL_RISK_GUARD_KEY = 'josh_fx_book_risk_guard_v1';
const LOCAL_DAILY_BIAS_KEY = 'josh_fx_book_daily_bias_v1';
const DEFAULT_RISK_GUARD: RiskGuardSettings = {
  maxDailyLoss: 300,
  maxLossesPerDay: 2,
};

function createEmptyDailyBias(dateKey: string): DailyBiasNote {
  return {
    dateKey,
    bias: 'Neutral',
    htfNotes: '',
    newsReminders: '',
  };
}

function loadLocalDailyBias(todayDateKey: string): DailyBiasNote {
  try {
    const raw = localStorage.getItem(LOCAL_DAILY_BIAS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.dateKey === todayDateKey) {
        const bias =
          parsed.bias === 'Bullish' || parsed.bias === 'Bearish' || parsed.bias === 'Neutral'
            ? parsed.bias
            : 'Neutral';
        return {
          dateKey: todayDateKey,
          bias,
          htfNotes: typeof parsed.htfNotes === 'string' ? parsed.htfNotes : '',
          newsReminders: typeof parsed.newsReminders === 'string' ? parsed.newsReminders : '',
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return createEmptyDailyBias(todayDateKey);
}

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

function loadLocalRiskGuard(): RiskGuardSettings {
  try {
    const raw = localStorage.getItem(LOCAL_RISK_GUARD_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          maxDailyLoss: Math.max(0, Number(parsed.maxDailyLoss) || 0),
          maxLossesPerDay: Math.max(0, Math.floor(Number(parsed.maxLossesPerDay) || 0)),
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_RISK_GUARD };
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('journal');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [trades, setTrades] = useState<TradeRecord[]>(loadLocalTrades);
  const [jkMessages, setJkMessages] = useState<JkChatMessage[]>(loadLocalJkMessages);
  const [riskGuardSettings, setRiskGuardSettings] =
    useState<RiskGuardSettings>(loadLocalRiskGuard);
  const [dailyBiasNote, setDailyBiasNote] = useState<DailyBiasNote>(() =>
    loadLocalDailyBias(getUgandaDateKey())
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [headerAvatarBroken, setHeaderAvatarBroken] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState<TradeRecord | null>(null);
  const [editingTrade, setEditingTrade] = useState<TradeRecord | null>(null);
  const [jkPrefillSetup, setJkPrefillSetup] = useState<JkSetupHandoff | null>(null);
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);
  const [ugandaClock, setUgandaClock] = useState<{
    parts: UgandaDateParts;
    killzone: UgandaKillzoneInfo;
  }>(() => {
    const now = new Date();
    return {
      parts: getUgandaDateParts(now),
      killzone: getUgandaKillzoneStatus(now),
    };
  });

  useEffect(() => {
    setHeaderAvatarBroken(false);
  }, [user?.photoURL]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setUgandaClock({
        parts: getUgandaDateParts(now),
        killzone: getUgandaKillzoneStatus(now),
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const dailyLossGuard = React.useMemo(
    () => evaluateDailyLossGuard(trades, ugandaClock.parts.dateKey, riskGuardSettings),
    [trades, ugandaClock.parts.dateKey, riskGuardSettings]
  );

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
            isPartialClose: Boolean(data.isPartialClose),
            partialClosePercent:
              typeof data.partialClosePercent === 'number' ? data.partialClosePercent : undefined,
            tp1Price: typeof data.tp1Price === 'number' ? data.tp1Price : undefined,
            tp1Pnl: typeof data.tp1Pnl === 'number' ? data.tp1Pnl : undefined,
            runnerOutcome: data.runnerOutcome,
            runnerPnl: typeof data.runnerPnl === 'number' ? data.runnerPnl : undefined,
            session: data.session ?? 'New York Killzone',
            setupTag: data.setupTag ?? 'FVG',
            setupGrade: data.setupGrade,
            confluenceScore:
              typeof data.confluenceScore === 'number' ? data.confluenceScore : undefined,
            emotion: data.emotion ?? 'Calm',
            checklist: data.checklist ?? {
              htfAligned: true,
              liquiditySwept: true,
              zoneMitigated: true,
              killzoneTiming: true,
              rrValid: true,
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

    const riskGuardDocPath = `users/${user.uid}/settings/riskGuard`;
    const unsubRiskGuard = onSnapshot(
      doc(db, `users/${user.uid}/settings`, 'riskGuard'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setRiskGuardSettings({
            maxDailyLoss: Math.max(0, Number(data.maxDailyLoss) || 0),
            maxLossesPerDay: Math.max(0, Math.floor(Number(data.maxLossesPerDay) || 0)),
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, riskGuardDocPath);
      }
    );

    const dailyBiasDocPath = `users/${user.uid}/dailyBias/current`;
    const unsubDailyBias = onSnapshot(
      doc(db, `users/${user.uid}/dailyBias`, 'current'),
      (snap) => {
        const todayKey = getUgandaDateKey();
        if (snap.exists()) {
          const data = snap.data();
          if (data.dateKey === todayKey) {
            const bias =
              data.bias === 'Bullish' || data.bias === 'Bearish' || data.bias === 'Neutral'
                ? data.bias
                : 'Neutral';
            setDailyBiasNote({
              dateKey: todayKey,
              bias,
              htfNotes: typeof data.htfNotes === 'string' ? data.htfNotes : '',
              newsReminders: typeof data.newsReminders === 'string' ? data.newsReminders : '',
            });
            return;
          }
        }
        setDailyBiasNote(createEmptyDailyBias(todayKey));
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, dailyBiasDocPath);
      }
    );

    return () => {
      unsubTrades();
      unsubMessages();
      unsubRiskGuard();
      unsubDailyBias();
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LOCAL_RISK_GUARD_KEY, JSON.stringify(riskGuardSettings));
      } catch {
        // Ignore storage write errors
      }
    }
  }, [riskGuardSettings, user]);

  const handleUpdateRiskGuard = async (next: RiskGuardSettings) => {
    setRiskGuardSettings(next);
    try {
      localStorage.setItem(LOCAL_RISK_GUARD_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }

    if (user) {
      const docPath = `users/${user.uid}/settings/riskGuard`;
      try {
        await setDoc(doc(db, `users/${user.uid}/settings`, 'riskGuard'), {
          userId: user.uid,
          maxDailyLoss: next.maxDailyLoss,
          maxLossesPerDay: next.maxLossesPerDay,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      }
    }
  };

  const handleSaveDailyBias = async (next: DailyBiasNote) => {
    setDailyBiasNote(next);
    try {
      localStorage.setItem(LOCAL_DAILY_BIAS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }

    if (user) {
      const docPath = `users/${user.uid}/dailyBias/current`;
      try {
        await setDoc(doc(db, `users/${user.uid}/dailyBias`, 'current'), {
          userId: user.uid,
          dateKey: next.dateKey.slice(0, 16),
          bias: next.bias,
          htfNotes: next.htfNotes.slice(0, 1000),
          newsReminders: next.newsReminders.slice(0, 600),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      }
    }
  };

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

      const computedConfluence = calculateConfluenceScore(payload.checklist);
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
        setupGrade: payload.setupGrade ?? computedConfluence.grade,
        confluenceScore:
          typeof payload.confluenceScore === 'number'
            ? payload.confluenceScore
            : computedConfluence.score,
        emotion: payload.emotion,
        checklist: {
          htfAligned: Boolean(payload.checklist.htfAligned),
          liquiditySwept: Boolean(payload.checklist.liquiditySwept),
          zoneMitigated: Boolean(payload.checklist.zoneMitigated),
          killzoneTiming: Boolean(payload.checklist.killzoneTiming),
          rrValid: Boolean(payload.checklist.rrValid),
        },
        updatedAt: serverTimestamp(),
      };

      if (payload.isPartialClose) {
        firestorePayload.isPartialClose = true;
        if (typeof payload.partialClosePercent === 'number') {
          firestorePayload.partialClosePercent = payload.partialClosePercent;
        }
        if (typeof payload.tp1Price === 'number' && payload.tp1Price > 0) {
          firestorePayload.tp1Price = payload.tp1Price;
        }
        if (typeof payload.tp1Pnl === 'number') {
          firestorePayload.tp1Pnl = payload.tp1Pnl;
        }
        if (payload.runnerOutcome) {
          firestorePayload.runnerOutcome = payload.runnerOutcome;
        }
        if (typeof payload.runnerPnl === 'number') {
          firestorePayload.runnerPnl = payload.runnerPnl;
        }
      } else if (existingId) {
        firestorePayload.isPartialClose = false;
        firestorePayload.partialClosePercent = deleteField();
        firestorePayload.tp1Price = deleteField();
        firestorePayload.tp1Pnl = deleteField();
        firestorePayload.runnerOutcome = deleteField();
        firestorePayload.runnerPnl = deleteField();
      }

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
          createdAt: Date.now(),
        };
        setTrades((prev) => [newTrade, ...prev]);
      }
    }

    setEditingTrade(null);
    setActiveTab('journal');
  };

  const handleUpdateTradeScreenshots = async (
    trade: TradeRecord,
    updates: { beforeScreenshot?: string; afterScreenshot?: string }
  ) => {
    const nextBefore =
      updates.beforeScreenshot !== undefined
        ? updates.beforeScreenshot || undefined
        : trade.beforeScreenshot;
    const nextAfter =
      updates.afterScreenshot !== undefined
        ? updates.afterScreenshot || undefined
        : trade.afterScreenshot;

    if (user) {
      const colPath = `users/${user.uid}/trades`;
      const docRef = doc(db, colPath, trade.id);
      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (updates.beforeScreenshot !== undefined) {
        patch.beforeScreenshot =
          updates.beforeScreenshot && updates.beforeScreenshot.length <= 350000
            ? updates.beforeScreenshot
            : deleteField();
      }
      if (updates.afterScreenshot !== undefined) {
        patch.afterScreenshot =
          updates.afterScreenshot && updates.afterScreenshot.length <= 350000
            ? updates.afterScreenshot
            : deleteField();
      }
      try {
        await updateDoc(docRef, patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `${colPath}/${trade.id}`);
      }
    } else {
      setTrades((prev) =>
        prev.map((t) =>
          t.id === trade.id
            ? { ...t, beforeScreenshot: nextBefore, afterScreenshot: nextAfter }
            : t
        )
      );
    }

    setSelectedTrade((prev) =>
      prev && prev.id === trade.id
        ? { ...prev, beforeScreenshot: nextBefore, afterScreenshot: nextAfter }
        : prev
    );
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

    const replyText = String(data.text || '').slice(0, 25000);
    const resolvedPair =
      input.pairContext && input.pairContext !== 'Auto' && input.pairContext !== 'All'
        ? input.pairContext
        : detectPairFromPrompt(replyText) ?? 'Auto';

    const assistantMessage: JkChatMessage = {
      id: createSafeDocId('msg'),
      role: 'assistant',
      text: replyText,
      pairContext: resolvedPair,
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
          pairContext: resolvedPair.slice(0, 20),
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
    <div className="min-h-screen bg-[#090D16] text-slate-50 flex flex-col">
      {/* Clean Mobile-First Top Bar: Hamburger (Left) · Brand · Profile Avatar (Right) */}
      <header className="sticky top-0 z-30 h-14 pt-safe bg-[#090D16]/90 backdrop-blur-md border-b border-[#1E293B]">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              data-testid="open-drawer-btn"
              aria-label="Open menu drawer"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[#111827] border border-transparent hover:border-[#1E293B] transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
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

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              data-testid="header-profile-avatar"
              aria-label="Open profile and tools menu"
              title={user ? `${user.displayName || user.email || 'Trader'} · Menu` : 'Open Trader Menu'}
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {user?.photoURL && !headerAvatarBroken ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Trader profile'}
                  referrerPolicy="no-referrer"
                  onError={() => setHeaderAvatarBroken(true)}
                  className="w-9 h-9 rounded-full object-cover border border-emerald-500/45"
                />
              ) : (
                <span className="w-9 h-9 rounded-full bg-[#111827] border border-emerald-500/40 flex items-center justify-center text-xs font-bold text-emerald-300">
                  {getUserInitials(user)}
                </span>
              )}
              {user && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#090D16]"
                />
              )}
            </button>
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
        {/* Live Kampala EAT Killzone Indicator & Next Killzone Countdown */}
        <div
          data-testid="uganda-clock-bar"
          className="mb-4 rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span
              data-testid="uganda-time-value"
              className="font-mono tabular-nums font-bold text-white whitespace-nowrap"
            >
              {ugandaClock.parts.time24} EAT
            </span>
            <span className="hidden sm:inline text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-slate-400 truncate">
              Kampala, {ugandaClock.parts.displayDate}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <span
              data-testid="live-killzone-badge"
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                ugandaClock.killzone.status === 'London Killzone' ||
                ugandaClock.killzone.status === 'New York Killzone'
                  ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                  : ugandaClock.killzone.status === 'Asian'
                  ? 'bg-sky-500/15 border border-sky-500/35 text-sky-300'
                  : 'bg-slate-800/80 border border-[#1E293B] text-slate-300'
              }`}
            >
              {ugandaClock.killzone.status}
            </span>
            <span
              data-testid="next-killzone-countdown"
              className="text-[11px] text-slate-400 font-mono tabular-nums whitespace-nowrap"
            >
              Next:{' '}
              {ugandaClock.killzone.nextKillzoneName === 'London Killzone' ? 'London KZ' : 'NY KZ'}{' '}
              in {ugandaClock.killzone.countdownText}
            </span>
          </div>
        </div>

        {activeTab === 'journal' && (
          <JournalTab
            trades={trades}
            todayDateKey={ugandaClock.parts.dateKey}
            dailyBiasNote={dailyBiasNote}
            onSaveDailyBias={handleSaveDailyBias}
            riskGuardSettings={riskGuardSettings}
            dailyLossGuard={dailyLossGuard}
            onUpdateRiskGuard={handleUpdateRiskGuard}
            onSelectTrade={(t) => setSelectedTrade(t)}
            onOpenLightbox={(img) => setLightboxImage(img)}
            onGoToLogTrade={() => {
              setEditingTrade(null);
              setActiveTab('log');
            }}
          />
        )}

        {activeTab === 'log' && (
          <LogTradeTab
            editingTrade={editingTrade}
            prefillSetup={jkPrefillSetup}
            dailyLossGuard={dailyLossGuard}
            riskGuardSettings={riskGuardSettings}
            onClearPrefill={() => setJkPrefillSetup(null)}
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
            onCopySetupToLogTrade={(setup) => {
              setEditingTrade(null);
              setJkPrefillSetup(setup);
              setActiveTab('log');
            }}
            onOpenLightbox={(img) => setLightboxImage(img)}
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
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B1120]/95 backdrop-blur-md border-t border-[#1E293B] pb-safe"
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
        onUpdateScreenshots={handleUpdateTradeScreenshots}
        onOpenLightbox={(img) => setLightboxImage(img)}
      />

      {/* Slide-Out Side Drawer */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        user={user}
        trades={trades}
        riskGuardSettings={riskGuardSettings}
        dailyLossGuard={dailyLossGuard}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onUpdateRiskGuard={handleUpdateRiskGuard}
        onApplyCalcToLogTrade={(handoff) => {
          const entry = handoff.entryPrice ?? 0;
          const sl = handoff.stopLoss ?? 0;
          const inferredDir = entry > 0 && sl > 0 && sl > entry ? 'Sell' : 'Buy';
          setEditingTrade(null);
          setJkPrefillSetup({
            pair: handoff.pair,
            direction: handoff.direction ?? inferredDir,
            entryPrice: entry,
            stopLoss: sl,
            takeProfit: handoff.takeProfit ?? 0,
            lotSize: handoff.lotSize,
          });
          setActiveTab('log');
        }}
      />

      {/* Full-Screen Zoomable Screenshot Lightbox */}
      <ImageLightbox
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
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
