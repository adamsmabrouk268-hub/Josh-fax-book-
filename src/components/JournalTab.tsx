import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Maximize2,
  PlusCircle,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import type {
  DailyBiasNote,
  PairFilter,
  RiskGuardSettings,
  TradeRecord,
} from '../types/trading';
import {
  buildTradesCsv,
  computeJournalMetrics,
  filterTradesByPair,
  formatCurrencySigned,
  formatPriceByPair,
  getTradeSetupGrade,
  type DailyLossGuardStatus,
} from '../utils/tradingMath';
import { getUgandaDateKey } from '../utils/ugandaTime';
import { DailyBiasCard } from './DailyBiasCard';
import { EquityCurveChart } from './EquityCurveChart';
import { SetupTagChart } from './SetupTagChart';
import type { LightboxImage } from './ImageLightbox';

interface JournalTabProps {
  trades: TradeRecord[];
  todayDateKey: string;
  dailyBiasNote: DailyBiasNote;
  onSaveDailyBias: (next: DailyBiasNote) => Promise<void> | void;
  riskGuardSettings: RiskGuardSettings;
  dailyLossGuard: DailyLossGuardStatus;
  onUpdateRiskGuard: (next: RiskGuardSettings) => void;
  onSelectTrade: (trade: TradeRecord) => void;
  onOpenLightbox: (image: LightboxImage) => void;
  onGoToLogTrade: () => void;
}

const PAIR_FILTERS: PairFilter[] = ['All', 'XAUUSD', 'BTC', 'EURUSD', 'GBPUSD'];

export const JournalTab: React.FC<JournalTabProps> = ({
  trades,
  todayDateKey,
  dailyBiasNote,
  onSaveDailyBias,
  riskGuardSettings,
  dailyLossGuard,
  onUpdateRiskGuard,
  onSelectTrade,
  onOpenLightbox,
  onGoToLogTrade,
}) => {
  const [pairFilter, setPairFilter] = useState<PairFilter>('All');
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [maxLossInput, setMaxLossInput] = useState<string>(
    String(riskGuardSettings.maxDailyLoss)
  );
  const [maxCountInput, setMaxCountInput] = useState<string>(
    String(riskGuardSettings.maxLossesPerDay)
  );
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);

  const filteredTrades = useMemo(() => {
    const list = filterTradesByPair(trades, pairFilter);
    return [...list].sort((a, b) => b.dateTime.localeCompare(a.dateTime));
  }, [trades, pairFilter]);

  const metrics = useMemo(() => computeJournalMetrics(filteredTrades), [filteredTrades]);

  const netPositive = metrics.netPnl > 0;
  const netNegative = metrics.netPnl < 0;

  const handleSaveRiskGuard = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMaxLoss = Math.max(0, Number(maxLossInput) || 0);
    const parsedMaxCount = Math.max(0, Math.floor(Number(maxCountInput) || 0));
    onUpdateRiskGuard({
      maxDailyLoss: parsedMaxLoss,
      maxLossesPerDay: parsedMaxCount,
    });
    setSettingsSavedMsg('Daily Loss Guard saved');
    window.setTimeout(() => setSettingsSavedMsg(null), 2500);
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

  return (
    <div className="space-y-5">
      {/* Collapsible Today's HTF Bias & News Reminder Card */}
      <DailyBiasCard
        todayDateKey={todayDateKey}
        note={dailyBiasNote}
        onSaveNote={onSaveDailyBias}
      />

      {/* Pro Trading Analytics KPI Strip (6 Metrics) */}
      <section aria-label="Performance metrics">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4">
            <p className="text-xs text-slate-400">Net PnL</p>
            <p
              data-testid="metric-net-pnl"
              className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 ${
                netPositive
                  ? 'text-emerald-400'
                  : netNegative
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {formatCurrencySigned(metrics.netPnl)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              {metrics.wins}W · {metrics.losses}L · {metrics.breakevens}BE
            </p>
          </div>

          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4">
            <p className="text-xs text-slate-400">Win Rate</p>
            <p
              data-testid="metric-win-rate"
              className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1"
            >
              {metrics.winRate.toFixed(1)}%
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              {metrics.totalTrades} total {metrics.totalTrades === 1 ? 'trade' : 'trades'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4">
            <p className="text-xs text-slate-400">Profit Factor</p>
            <p
              data-testid="metric-profit-factor"
              className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1"
            >
              {metrics.profitFactor === null ? '∞' : metrics.profitFactor.toFixed(2)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              +${metrics.grossProfit.toFixed(0)} / -${metrics.grossLoss.toFixed(0)}
            </p>
          </div>

          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4">
            <p className="text-xs text-slate-400">Average R:R</p>
            <p
              data-testid="metric-avg-rr"
              className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-1"
            >
              1:{metrics.avgRR.toFixed(2)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Blended planned / partial R:R</p>
          </div>

          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4">
            <p className="text-xs text-slate-400">Expectancy</p>
            <p
              data-testid="metric-expectancy"
              className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 ${
                metrics.expectancy > 0
                  ? 'text-emerald-400'
                  : metrics.expectancy < 0
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {formatCurrencySigned(metrics.expectancy)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              $/trade · W +${metrics.avgWin.toFixed(0)} / L -${metrics.avgLoss.toFixed(0)}
            </p>
          </div>

          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4">
            <p className="text-xs text-slate-400">Max Drawdown</p>
            <p
              data-testid="metric-max-drawdown"
              className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 ${
                metrics.maxDrawdown > 0 ? 'text-rose-400' : 'text-white'
              }`}
            >
              {metrics.maxDrawdown > 0 ? `-$${metrics.maxDrawdown.toFixed(2)}` : '$0.00'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Peak-to-trough equity drop</p>
          </div>
        </div>
      </section>

      {/* Dual Analytics Zone: Gradient Equity Curve + Setup Tag Performance Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <EquityCurveChart trades={filteredTrades} pairLabel={pairFilter} />
        <SetupTagChart trades={filteredTrades} pairLabel={pairFilter} />
      </div>

      {/* Pair Filter Controls & Journal Settings Trigger */}
      <section
        aria-label="Filter trades by pair"
        className="flex items-center justify-between gap-3 flex-wrap"
      >
        <div
          role="tablist"
          aria-label="Pair filter"
          className="flex items-center gap-1.5 flex-wrap"
        >
          {PAIR_FILTERS.map((pair) => {
            const active = pairFilter === pair;
            return (
              <button
                key={pair}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPairFilter(pair)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#111827] text-slate-300 border border-[#1E293B] hover:border-slate-600 hover:text-white'
                }`}
              >
                {pair}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMaxLossInput(String(riskGuardSettings.maxDailyLoss));
              setMaxCountInput(String(riskGuardSettings.maxLossesPerDay));
              setSettingsOpen((prev) => !prev);
            }}
            aria-expanded={settingsOpen}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              settingsOpen
                ? 'bg-slate-800 border-emerald-500/50 text-white'
                : 'bg-[#111827] border-[#1E293B] text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            <Settings className="w-3.5 h-3.5 text-slate-400" />
            Journal Settings
          </button>

          <button
            type="button"
            onClick={onGoToLogTrade}
            className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#111827] border border-[#1E293B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
            New Trade
          </button>
        </div>
      </section>

      {/* Expandable Journal Settings: Daily Loss Guard & CSV Export */}
      {settingsOpen && (
        <section
          aria-label="Journal settings"
          data-testid="journal-settings-panel"
          className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-5"
        >
          {/* Daily Drawdown & Loss Guard Configuration */}
          <form onSubmit={handleSaveRiskGuard} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <h3 className="text-sm font-semibold text-white">
                  Daily Drawdown &amp; Loss Guard
                </h3>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                Today: {formatCurrencySigned(dailyLossGuard.todayNetPnl)} ·{' '}
                {dailyLossGuard.todayLossCount}L
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="guard-max-loss"
                  className="block text-xs font-medium text-slate-400 mb-1"
                >
                  Daily Max Loss ($)
                </label>
                <input
                  id="guard-max-loss"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={maxLossInput}
                  onChange={(e) => setMaxLossInput(e.target.value)}
                  placeholder="300"
                  className="w-full min-h-[40px] rounded-xl bg-[#090D16] border border-[#1E293B] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="guard-max-count"
                  className="block text-xs font-medium text-slate-400 mb-1"
                >
                  Max Losses / Day
                </label>
                <input
                  id="guard-max-count"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={maxCountInput}
                  onChange={(e) => setMaxCountInput(e.target.value)}
                  placeholder="2"
                  className="w-full min-h-[40px] rounded-xl bg-[#090D16] border border-[#1E293B] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] text-slate-400">
                Set 0 to disable a rule. Evaluated in Uganda EAT daily.
              </p>
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Save Limits
              </button>
            </div>
            {settingsSavedMsg && (
              <p className="text-xs font-medium text-emerald-400">{settingsSavedMsg}</p>
            )}
          </form>

          {/* Export Trade Data to CSV */}
          <div className="flex flex-col justify-between gap-3 lg:border-l lg:border-[#1E293B] lg:pl-5 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#1E293B]">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">Export Trade Journal</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Export all logged trades ({trades.length}) including pair, EAT date, direction, net
                PnL, R:R, SMC setup grade, setup tag, session, and execution notes into a CSV file.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] font-mono tabular-nums text-slate-500 truncate">
                josh-fx-book-trades-{getUgandaDateKey()}.csv
              </span>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={trades.length === 0}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Download CSV
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Trade List */}
      <section aria-label="Logged trades">
        {filteredTrades.length === 0 ? (
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-8 text-center space-y-3">
            <p className="text-base font-semibold text-white">
              No {pairFilter === 'All' ? '' : `${pairFilter} `}trades logged yet
            </p>
            <p className="text-sm text-slate-400 max-w-sm mx-auto">
              Scan an MT5 screenshot or enter a trade manually to start tracking your SMC edge.
            </p>
            <button
              type="button"
              onClick={onGoToLogTrade}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              Log First Trade
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3" data-testid="journal-trade-list">
            {filteredTrades.map((trade) => {
              const isWin = trade.pnl > 0 || trade.outcome === 'Win';
              const isLoss = trade.pnl < 0 || trade.outcome === 'Loss';
              const isBuy = trade.direction === 'Buy';
              const hasThumbs = Boolean(trade.beforeScreenshot || trade.afterScreenshot);
              const confluence = getTradeSetupGrade(trade);

              const gradeBadgeClass =
                confluence.grade === 'A+'
                  ? 'bg-emerald-500/12 border border-emerald-500/30 text-emerald-300'
                  : confluence.grade === 'B'
                  ? 'bg-amber-500/12 border border-amber-500/30 text-amber-300'
                  : 'bg-rose-500/12 border border-rose-500/30 text-rose-300';

              return (
                <article
                  key={trade.id}
                  className="rounded-2xl bg-[#111827] border border-[#1E293B] hover:border-slate-600/90 transition-colors overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrade(trade)}
                    aria-label={`View ${trade.pair} ${trade.direction} Grade ${confluence.grade} trade from ${trade.dateTime}`}
                    className="w-full text-left p-4 space-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-base font-bold text-white tracking-tight mr-0.5">
                            {trade.pair}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                              isBuy
                                ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                                : 'bg-rose-500/12 border-rose-500/25 text-rose-300'
                            }`}
                          >
                            {isBuy ? (
                              <ArrowUpRight className="w-3 h-3" />
                            ) : (
                              <ArrowDownRight className="w-3 h-3" />
                            )}
                            {trade.direction.toUpperCase()}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                              isWin
                                ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                                : isLoss
                                ? 'bg-rose-500/12 border-rose-500/25 text-rose-300'
                                : 'bg-slate-800/80 border-[#1E293B] text-slate-300'
                            }`}
                          >
                            {trade.outcome}
                          </span>
                          <span
                            data-testid="trade-grade-badge"
                            className={`px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-bold ${gradeBadgeClass}`}
                          >
                            {confluence.grade}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-medium">
                            {trade.setupTag}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-800/80 border border-[#1E293B] text-slate-300 font-medium">
                            {trade.session}
                          </span>
                          {trade.isPartialClose && (
                            <span
                              data-testid="trade-partial-badge"
                              className="px-2 py-0.5 rounded-md bg-sky-500/12 border border-sky-500/25 text-sky-300 font-medium font-mono tabular-nums"
                            >
                              Partial · {trade.partialClosePercent ?? 50}% TP1
                              {trade.runnerOutcome === 'Breakeven'
                                ? ' · BE'
                                : trade.runnerOutcome
                                ? ` · ${trade.runnerOutcome}`
                                : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`text-base font-bold font-mono tabular-nums ${
                            isWin
                              ? 'text-emerald-400'
                              : isLoss
                              ? 'text-rose-400'
                              : 'text-slate-200'
                          }`}
                        >
                          {formatCurrencySigned(trade.pnl)}
                        </p>
                        <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                          1:{trade.riskReward.toFixed(2)} R:R
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400 pt-1 border-t border-[#1E293B]/70">
                      <span className="truncate">
                        E {formatPriceByPair(trade.entryPrice, trade.pair)} · {trade.lotSize.toFixed(2)} lots
                      </span>
                      <span className="shrink-0">{trade.dateTime.replace('T', ' ')} EAT</span>
                    </div>
                  </button>

                  {hasThumbs && (
                    <div className="px-4 pb-3.5 pt-2.5 border-t border-[#1E293B]/70 bg-[#090D16]/40 flex items-center gap-2.5">
                      {trade.beforeScreenshot && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenLightbox({
                              src: trade.beforeScreenshot!,
                              title: `${trade.pair} · MT5 Execution`,
                              subtitle: `${trade.direction} · ${trade.dateTime.replace('T', ' ')} EAT`,
                            })
                          }
                          aria-label={`Zoom ${trade.pair} MT5 Execution screenshot`}
                          className="group relative h-12 w-24 rounded-lg overflow-hidden border border-[#1E293B] bg-slate-950 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                        >
                          <img
                            src={trade.beforeScreenshot}
                            alt={`${trade.pair} MT5 execution thumbnail`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-0.5 left-0.5 rounded bg-[#090D16]/85 px-1 py-0.5 text-[9px] font-semibold text-slate-200">
                            MT5
                          </span>
                        </button>
                      )}
                      {trade.afterScreenshot && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenLightbox({
                              src: trade.afterScreenshot!,
                              title: `${trade.pair} · TradingView Markup`,
                              subtitle: `${trade.direction} · ${trade.setupTag}`,
                            })
                          }
                          aria-label={`Zoom ${trade.pair} TradingView Markup screenshot`}
                          className="group relative h-12 w-24 rounded-lg overflow-hidden border border-[#1E293B] bg-slate-950 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                        >
                          <img
                            src={trade.afterScreenshot}
                            alt={`${trade.pair} TradingView markup thumbnail`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-0.5 left-0.5 rounded bg-[#090D16]/85 px-1 py-0.5 text-[9px] font-semibold text-emerald-300">
                            TV
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectTrade(trade)}
                        className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1 ml-auto font-medium"
                      >
                        <Maximize2 className="w-3 h-3" />
                        Details
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
