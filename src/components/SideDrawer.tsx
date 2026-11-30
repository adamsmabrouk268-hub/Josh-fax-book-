import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Brain,
  Calculator,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  LogIn,
  LogOut,
  PlusSquare,
  Share,
  ShieldAlert,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type {
  JkSetupHandoff,
  RiskGuardSettings,
  TradeRecord,
} from '../types/trading';
import {
  buildSetupTagPerformance,
  buildTradesCsv,
  calculatePositionSize,
  computeJournalMetrics,
  formatCurrencySigned,
  getTradeSetupGrade,
  type DailyLossGuardStatus,
} from '../utils/tradingMath';
import { getUgandaDateKey } from '../utils/ugandaTime';

interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  trades: TradeRecord[];
  riskGuardSettings: RiskGuardSettings;
  dailyLossGuard: DailyLossGuardStatus;
  onGoogleSignIn: () => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
  onUpdateRiskGuard: (next: RiskGuardSettings) => Promise<void> | void;
  onApplyCalcToLogTrade: (handoff: Partial<JkSetupHandoff> & { pair: string; lotSize: number }) => void;
}

interface HabitCoachInsight {
  headline: string;
  strength: string;
  leak: string;
  nextSessionRule: string;
}

type DrawerSection = 'risk' | 'calculator' | 'coach' | 'export' | 'install';

const CALC_PAIRS = ['XAUUSD', 'BTC', 'EURUSD', 'GBPUSD'] as const;
const RISK_PRESETS = ['0.5', '1', '2'] as const;
const BALANCE_STORAGE_KEY = 'josh_fx_book_account_balance_v1';

function loadStoredBalance(): string {
  try {
    const raw = localStorage.getItem(BALANCE_STORAGE_KEY);
    if (raw && Number(raw) > 0) return raw;
  } catch {
    // Ignore storage read errors
  }
  return '10000';
}

export function getUserInitials(user: User | null): string {
  if (!user) return 'JF';
  const name = (user.displayName || '').trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (user.email) {
    return user.email.slice(0, 2).toUpperCase();
  }
  return 'JF';
}

export const SideDrawer: React.FC<SideDrawerProps> = ({
  open,
  onClose,
  user,
  trades,
  riskGuardSettings,
  dailyLossGuard,
  onGoogleSignIn,
  onSignOut,
  onUpdateRiskGuard,
  onApplyCalcToLogTrade,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [expandedSection, setExpandedSection] = useState<DrawerSection | null>('risk');

  // Risk Guard State
  const [maxLossInput, setMaxLossInput] = useState<string>(
    String(riskGuardSettings.maxDailyLoss)
  );
  const [maxCountInput, setMaxCountInput] = useState<string>(
    String(riskGuardSettings.maxLossesPerDay)
  );
  const [riskSavedMsg, setRiskSavedMsg] = useState<string | null>(null);

  // Position Size Calculator State
  const [calcPair, setCalcPair] = useState<(typeof CALC_PAIRS)[number]>('XAUUSD');
  const [balance, setBalance] = useState<string>(loadStoredBalance);
  const [riskPercent, setRiskPercent] = useState<string>('1');
  const [calcEntry, setCalcEntry] = useState<string>('');
  const [calcSl, setCalcSl] = useState<string>('');

  // AI Habit Coach State
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [coachInsight, setCoachInsight] = useState<HabitCoachInsight | null>(null);

  // Avatar image fallback
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    setAvatarBroken(false);
  }, [user?.photoURL]);

  useEffect(() => {
    setMaxLossInput(String(riskGuardSettings.maxDailyLoss));
    setMaxCountInput(String(riskGuardSettings.maxLossesPerDay));
  }, [riskGuardSettings]);

  useEffect(() => {
    try {
      if (Number(balance) > 0) {
        localStorage.setItem(BALANCE_STORAGE_KEY, balance);
      }
    } catch {
      // Ignore storage write errors
    }
  }, [balance]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const calcResult = useMemo(
    () =>
      calculatePositionSize({
        pair: calcPair,
        accountBalance: Number(balance),
        riskPercent: Number(riskPercent),
        entryPrice: Number(calcEntry),
        stopLoss: Number(calcSl),
      }),
    [calcPair, balance, riskPercent, calcEntry, calcSl]
  );

  const handleSaveRiskGuard = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMaxLoss = Math.max(0, Number(maxLossInput) || 0);
    const parsedMaxCount = Math.max(0, Math.floor(Number(maxCountInput) || 0));
    await onUpdateRiskGuard({
      maxDailyLoss: parsedMaxLoss,
      maxLossesPerDay: parsedMaxCount,
    });
    setRiskSavedMsg('Daily risk rules updated');
    window.setTimeout(() => setRiskSavedMsg(null), 2500);
  };

  const handleDownloadCsv = () => {
    const csvContent = buildTradesCsv(trades);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `josh-fx-book-trades-${getUgandaDateKey()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRunHabitCoach = async () => {
    setCoachLoading(true);
    setCoachError(null);
    try {
      const metrics = computeJournalMetrics(trades);
      const setupBreakdown = buildSetupTagPerformance(trades);
      const emotionBreakdown: Record<string, { count: number; netPnl: number }> = {};
      const gradeBreakdown: Record<string, { count: number; netPnl: number }> = {};

      for (const t of trades) {
        const emo = t.emotion || 'Calm';
        if (!emotionBreakdown[emo]) emotionBreakdown[emo] = { count: 0, netPnl: 0 };
        emotionBreakdown[emo].count += 1;
        emotionBreakdown[emo].netPnl = Number((emotionBreakdown[emo].netPnl + t.pnl).toFixed(2));

        const g = getTradeSetupGrade(t).grade;
        if (!gradeBreakdown[g]) gradeBreakdown[g] = { count: 0, netPnl: 0 };
        gradeBreakdown[g].count += 1;
        gradeBreakdown[g].netPnl = Number((gradeBreakdown[g].netPnl + t.pnl).toFixed(2));
      }

      const response = await fetch('/api/habit-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: {
            totalTrades: metrics.totalTrades,
            winRatePct: metrics.winRate,
            netPnlUsd: metrics.netPnl,
            expectancyUsdPerTrade: metrics.expectancy,
            maxDrawdownUsd: metrics.maxDrawdown,
            profitFactor: metrics.profitFactor,
            avgRR: metrics.avgRR,
            setupBreakdown: setupBreakdown.slice(0, 6),
            emotionBreakdown,
            gradeBreakdown,
            recentNotes: trades
              .slice(0, 5)
              .map((t) => `${t.pair} ${t.outcome} (${t.emotion}): ${t.notes || t.setupTag}`),
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not generate habit coaching right now.');
      }
      setCoachInsight(data as HabitCoachInsight);
    } catch (err: unknown) {
      setCoachError(
        err instanceof Error ? err.message : 'Unable to reach AI Habit Coach.'
      );
    } finally {
      setCoachLoading(false);
    }
  };

  const toggleSection = (key: DrawerSection) => {
    setExpandedSection((prev) => (prev === key ? null : key));
  };

  const initials = getUserInitials(user);

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!open}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />

      {/* Slide-out Drawer Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Josh FX Book side menu"
        data-testid="side-drawer"
        className={`relative z-10 h-full w-[88vw] max-w-[380px] bg-[#0B1120] border-r border-[#1E293B] shadow-2xl flex flex-col transition-transform duration-200 ease-out ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-4 py-3.5 pt-safe border-b border-[#1E293B] shrink-0">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon.svg"
              alt="Josh FX Book icon"
              className="w-7 h-7 rounded-lg shrink-0"
            />
            <span className="font-display text-sm font-bold tracking-tight text-white">
              Josh FX Book
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close side menu"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-safe space-y-3">
          {/* 1. Profile Card (Sign In / Sign Out) */}
          <section
            aria-label="Trader profile"
            data-testid="drawer-profile-card"
            className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4 space-y-3"
          >
            <div className="flex items-center gap-3">
              {user?.photoURL && !avatarBroken ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Trader avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarBroken(true)}
                  className="w-11 h-11 rounded-full object-cover border border-emerald-500/40 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-sm font-bold text-emerald-300 shrink-0">
                  {initials}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">
                  {user ? user.displayName || 'Josh Trader' : 'Guest Session'}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {user ? user.email || 'Cloud sync active' : 'Local browser journal · Sign in to sync'}
                </p>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#090D16] border border-[#1E293B] hover:border-rose-500/40 text-xs font-semibold text-slate-200 hover:text-rose-300 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-slate-950 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Sign In with Google
              </button>
            )}
          </section>

          {/* 2. Risk & Daily Drawdown Rules */}
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('risk')}
              aria-expanded={expandedSection === 'risk'}
              className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-white block truncate">
                    Risk &amp; Daily Drawdown Rules
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 block truncate">
                    Max ${riskGuardSettings.maxDailyLoss} · {riskGuardSettings.maxLossesPerDay}L / day
                  </span>
                </div>
              </div>
              {expandedSection === 'risk' ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {expandedSection === 'risk' && (
              <form
                onSubmit={handleSaveRiskGuard}
                data-testid="drawer-risk-section"
                className="px-4 pb-4 pt-3 border-t border-[#1E293B] space-y-3"
              >
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                  <span>Today (EAT)</span>
                  <span
                    className={
                      dailyLossGuard.todayNetPnl < 0
                        ? 'text-rose-400 font-semibold'
                        : dailyLossGuard.todayNetPnl > 0
                        ? 'text-emerald-400 font-semibold'
                        : 'text-slate-300'
                    }
                  >
                    {formatCurrencySigned(dailyLossGuard.todayNetPnl)} · {dailyLossGuard.todayLossCount}L
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="drawer-max-loss"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      Daily Max Loss ($)
                    </label>
                    <input
                      id="drawer-max-loss"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={maxLossInput}
                      onChange={(e) => setMaxLossInput(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl bg-[#090D16] border border-[#1E293B] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drawer-max-count"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      Max Losses / Day
                    </label>
                    <input
                      id="drawer-max-count"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={maxCountInput}
                      onChange={(e) => setMaxCountInput(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl bg-[#090D16] border border-[#1E293B] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">Set 0 to disable a rule</span>
                  <button
                    type="submit"
                    className="min-h-[36px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition-colors"
                  >
                    Save Rules
                  </button>
                </div>

                {riskSavedMsg && (
                  <p className="text-xs font-medium text-emerald-400">{riskSavedMsg}</p>
                )}
              </form>
            )}
          </div>

          {/* 3. Position Size Calculator */}
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('calculator')}
              aria-expanded={expandedSection === 'calculator'}
              className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Calculator className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-white block truncate">
                    Position Size Calculator
                  </span>
                  <span className="text-[11px] text-slate-400 block truncate">
                    MT5 lot sizing · XAUUSD, BTC, EURUSD, GBPUSD
                  </span>
                </div>
              </div>
              {expandedSection === 'calculator' ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {expandedSection === 'calculator' && (
              <div
                data-testid="drawer-calculator-section"
                className="px-4 pb-4 pt-3 border-t border-[#1E293B] space-y-3"
              >
                <div className="grid grid-cols-4 gap-1.5">
                  {CALC_PAIRS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setCalcPair(p)}
                      className={`min-h-[34px] rounded-lg text-[11px] font-semibold transition-colors ${
                        calcPair === p
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#090D16] text-slate-300 border border-[#1E293B] hover:border-slate-600'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="drawer-calc-balance"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      Balance ($)
                    </label>
                    <input
                      id="drawer-calc-balance"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={balance}
                      onChange={(e) => setBalance(e.target.value)}
                      className="w-full min-h-[38px] rounded-xl bg-[#090D16] border border-[#1E293B] px-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="drawer-calc-risk"
                        className="block text-[11px] font-medium text-slate-400"
                      >
                        Risk %
                      </label>
                      <div className="flex items-center gap-1">
                        {RISK_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRiskPercent(preset)}
                            className={`px-1 py-0.5 rounded text-[9px] font-mono font-semibold ${
                              riskPercent === preset
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-[#090D16] text-slate-400 border border-[#1E293B]'
                            }`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      id="drawer-calc-risk"
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={riskPercent}
                      onChange={(e) => setRiskPercent(e.target.value)}
                      className="w-full min-h-[38px] rounded-xl bg-[#090D16] border border-[#1E293B] px-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="drawer-calc-entry"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      Entry ({calcPair})
                    </label>
                    <input
                      id="drawer-calc-entry"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={calcEntry}
                      onChange={(e) => setCalcEntry(e.target.value)}
                      placeholder={calcPair === 'BTC' ? '95000' : calcPair === 'XAUUSD' ? '2650.00' : '1.08500'}
                      className="w-full min-h-[38px] rounded-xl bg-[#090D16] border border-[#1E293B] px-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drawer-calc-sl"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      Stop Loss
                    </label>
                    <input
                      id="drawer-calc-sl"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={calcSl}
                      onChange={(e) => setCalcSl(e.target.value)}
                      placeholder={calcPair === 'BTC' ? '94500' : calcPair === 'XAUUSD' ? '2645.00' : '1.08350'}
                      className="w-full min-h-[38px] rounded-xl bg-[#090D16] border border-[#1E293B] px-2.5 text-sm font-mono tabular-nums text-rose-300 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#090D16] border border-[#1E293B] p-3 flex items-center justify-between gap-2">
                  {calcResult.isValid ? (
                    <>
                      <div className="min-w-0">
                        <p
                          data-testid="drawer-calc-lot-result"
                          className="text-base font-bold font-mono tabular-nums text-emerald-400"
                        >
                          {calcResult.lotSize.toFixed(2)} lots
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-400">
                          Risk ${calcResult.riskAmount.toFixed(2)} · {calcResult.stopPips}{' '}
                          {calcResult.pipUnitLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyCalcToLogTrade({
                            pair: calcPair,
                            entryPrice: Number(calcEntry),
                            stopLoss: Number(calcSl),
                            lotSize: calcResult.lotSize,
                          });
                          onClose();
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[11px] font-bold text-slate-950 transition-colors whitespace-nowrap shrink-0"
                      >
                        Use in Log
                      </button>
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      {calcResult.error || 'Enter Entry and Stop Loss for MT5 lot size.'}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 4. AI Habit Coach */}
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('coach')}
              aria-expanded={expandedSection === 'coach'}
              className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Brain className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-white block truncate">
                    AI Habit Coach
                  </span>
                  <span className="text-[11px] text-slate-400 block truncate">
                    Audit emotions, discipline &amp; SMC edge
                  </span>
                </div>
              </div>
              {expandedSection === 'coach' ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {expandedSection === 'coach' && (
              <div
                data-testid="drawer-coach-section"
                className="px-4 pb-4 pt-3 border-t border-[#1E293B] space-y-3"
              >
                {trades.length === 0 ? (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Log at least 1 trade so the AI Habit Coach can audit your expectancy, SMC setups, and emotional discipline.
                  </p>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleRunHabitCoach}
                      disabled={coachLoading}
                      data-testid="run-habit-coach-btn"
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500/15 border border-sky-500/35 hover:bg-sky-500/25 text-xs font-semibold text-sky-200 transition-colors disabled:opacity-60"
                    >
                      {coachLoading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Reviewing {trades.length} logged {trades.length === 1 ? 'trade' : 'trades'}...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          {coachInsight ? 'Refresh Habit Audit' : `Run Habit Audit (${trades.length} trades)`}
                        </>
                      )}
                    </button>

                    {coachError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-2.5 text-xs text-rose-300"
                      >
                        {coachError}
                      </div>
                    )}

                    {coachInsight && (
                      <div
                        data-testid="habit-coach-result"
                        className="space-y-2.5 rounded-xl bg-[#090D16] border border-[#1E293B] p-3 text-xs"
                      >
                        <p className="font-bold text-white">{coachInsight.headline}</p>
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-emerald-400">Edge Working</p>
                          <p className="text-slate-300 leading-relaxed">{coachInsight.strength}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-rose-400">Leak to Fix</p>
                          <p className="text-slate-300 leading-relaxed">{coachInsight.leak}</p>
                        </div>
                        <div className="space-y-1 pt-1.5 border-t border-[#1E293B]">
                          <p className="text-[11px] font-semibold text-sky-300">Next Killzone Rule</p>
                          <p className="text-slate-200 leading-relaxed">
                            {coachInsight.nextSessionRule}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* 5. Export Trades (CSV) */}
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-white">Export Trades (CSV)</h3>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {trades.length} {trades.length === 1 ? 'trade' : 'trades'} ready · EAT timestamps
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={trades.length === 0}
                data-testid="drawer-export-csv-btn"
                className="min-h-[36px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-slate-950 transition-colors whitespace-nowrap shrink-0"
              >
                Download CSV
              </button>
            </div>
          </div>

          {/* 6. Install on iPhone Guide */}
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('install')}
              aria-expanded={expandedSection === 'install'}
              className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-white block truncate">
                    Install on iPhone Guide
                  </span>
                  <span className="text-[11px] text-slate-400 block truncate">
                    {isInstalled ? 'Installed as Home Screen app' : 'Add to iPhone Home Screen'}
                  </span>
                </div>
              </div>
              {expandedSection === 'install' ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {expandedSection === 'install' && (
              <div
                data-testid="drawer-iphone-guide"
                className="px-4 pb-4 pt-3 border-t border-[#1E293B] space-y-3"
              >
                {isInstalled ? (
                  <p className="text-xs text-emerald-400 font-medium">
                    Josh FX Book is already running in full-screen Home Screen mode.
                  </p>
                ) : (
                  <>
                    <ol className="space-y-2.5 text-xs text-slate-300">
                      <li className="flex items-start gap-2.5">
                        <span className="font-mono tabular-nums text-[11px] text-emerald-400 font-bold pt-0.5">
                          01
                        </span>
                        <span>
                          Open Josh FX Book in <strong className="text-white">Safari</strong> on your iPhone and tap the{' '}
                          <strong className="text-white inline-flex items-center gap-1">
                            <Share className="w-3 h-3 inline text-emerald-400" /> Share
                          </strong>{' '}
                          icon at the bottom bar.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-mono tabular-nums text-[11px] text-emerald-400 font-bold pt-0.5">
                          02
                        </span>
                        <span>
                          Scroll down and tap{' '}
                          <strong className="text-white inline-flex items-center gap-1">
                            <PlusSquare className="w-3 h-3 inline text-emerald-400" /> Add to Home Screen
                          </strong>
                          .
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-mono tabular-nums text-[11px] text-emerald-400 font-bold pt-0.5">
                          03
                        </span>
                        <span>
                          Tap <strong className="text-white">Add</strong> in the top-right to launch full-screen with the emerald candlestick app icon.
                        </span>
                      </li>
                    </ol>

                    {isInstallable && (
                      <button
                        type="button"
                        onClick={install}
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-slate-950 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Install App Now
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
