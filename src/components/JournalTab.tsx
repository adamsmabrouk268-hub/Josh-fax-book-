import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Image as ImageIcon, PlusCircle } from 'lucide-react';
import type { PairFilter, TradeRecord } from '../types/trading';
import {
  computeJournalMetrics,
  filterTradesByPair,
  formatCurrencySigned,
} from '../utils/tradingMath';

interface JournalTabProps {
  trades: TradeRecord[];
  onSelectTrade: (trade: TradeRecord) => void;
  onGoToLogTrade: () => void;
}

const PAIR_FILTERS: PairFilter[] = ['All', 'XAUUSD', 'BTC', 'EURUSD', 'GBPUSD'];

export const JournalTab: React.FC<JournalTabProps> = ({
  trades,
  onSelectTrade,
  onGoToLogTrade,
}) => {
  const [pairFilter, setPairFilter] = useState<PairFilter>('All');

  const filteredTrades = useMemo(() => {
    const list = filterTradesByPair(trades, pairFilter);
    return [...list].sort((a, b) => b.dateTime.localeCompare(a.dateTime));
  }, [trades, pairFilter]);

  const metrics = useMemo(() => computeJournalMetrics(filteredTrades), [filteredTrades]);

  const netPositive = metrics.netPnl > 0;
  const netNegative = metrics.netPnl < 0;

  return (
    <div className="space-y-6">
      {/* Performance Metrics Strip */}
      <section aria-label="Performance metrics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#111827] border border-slate-800/80 p-4">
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

          <div className="rounded-2xl bg-[#111827] border border-slate-800/80 p-4">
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

          <div className="rounded-2xl bg-[#111827] border border-slate-800/80 p-4">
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

          <div className="rounded-2xl bg-[#111827] border border-slate-800/80 p-4">
            <p className="text-xs text-slate-400">Average R:R</p>
            <p
              data-testid="metric-avg-rr"
              className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-1"
            >
              1:{metrics.avgRR.toFixed(2)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Risk-adjusted expectancy</p>
          </div>
        </div>
      </section>

      {/* Pair Filter Controls */}
      <section aria-label="Filter trades by pair" className="flex items-center justify-between gap-3 flex-wrap">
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
                    : 'bg-[#111827] text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
                }`}
              >
                {pair}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onGoToLogTrade}
          className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#111827] border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
          New Trade
        </button>
      </section>

      {/* Trade List */}
      <section aria-label="Logged trades">
        {filteredTrades.length === 0 ? (
          <div className="rounded-2xl bg-[#111827] border border-slate-800/80 p-8 text-center space-y-3">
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

              return (
                <button
                  key={trade.id}
                  type="button"
                  onClick={() => onSelectTrade(trade)}
                  aria-label={`View ${trade.pair} ${trade.direction} trade from ${trade.dateTime}`}
                  className="w-full text-left rounded-2xl bg-[#111827] border border-slate-800/80 hover:border-slate-700 p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className="text-base font-bold text-white tracking-tight">
                          {trade.pair}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[11px] font-semibold ${
                            isBuy
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {isBuy ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <ArrowDownRight className="w-3 h-3" />
                          )}
                          {trade.direction.toUpperCase()}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-400">
                        <span className="text-slate-200 font-medium">{trade.setupTag}</span>
                        <span aria-hidden="true">·</span>
                        <span>{trade.session}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {trade.dateTime.replace('T', ' ')} EAT
                        </span>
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

                  {hasThumbs && (
                    <div className="mt-3 pt-3 border-t border-slate-800/70 flex items-center gap-2.5">
                      {trade.beforeScreenshot && (
                        <div className="relative h-12 w-20 rounded-lg overflow-hidden border border-slate-800 bg-slate-900 shrink-0">
                          <img
                            src={trade.beforeScreenshot}
                            alt={`${trade.pair} before chart thumbnail`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      {trade.afterScreenshot && (
                        <div className="relative h-12 w-20 rounded-lg overflow-hidden border border-slate-800 bg-slate-900 shrink-0">
                          <img
                            src={trade.afterScreenshot}
                            alt={`${trade.pair} after chart thumbnail`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <span className="text-[11px] text-slate-400 inline-flex items-center gap-1 ml-auto">
                        <ImageIcon className="w-3.5 h-3.5" />
                        Tap for breakdown
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
