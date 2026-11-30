import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { TradeRecord } from '../types/trading';
import {
  buildCalendarMonth,
  extractDateKey,
  formatCurrencySigned,
} from '../utils/tradingMath';
import { getUgandaDateKey, getUgandaDateParts } from '../utils/ugandaTime';

interface CalendarTabProps {
  trades: TradeRecord[];
  onSelectTrade: (trade: TradeRecord) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function getInitialMonthInfo(trades: TradeRecord[]): { year: number; monthZeroIndexed: number } {
  if (trades.length > 0) {
    const sorted = [...trades].sort((a, b) => b.dateTime.localeCompare(a.dateTime));
    const key = extractDateKey(sorted[0].dateTime);
    if (key) {
      const [y, m] = key.split('-').map(Number);
      if (y && m) {
        return { year: y, monthZeroIndexed: m - 1 };
      }
    }
  }
  const uganda = getUgandaDateParts();
  return { year: uganda.year, monthZeroIndexed: uganda.monthZeroIndexed };
}

export const CalendarTab: React.FC<CalendarTabProps> = ({ trades, onSelectTrade }) => {
  const ugandaTodayKey = getUgandaDateKey();
  const initial = useMemo(() => getInitialMonthInfo(trades), [trades]);
  const [viewYear, setViewYear] = useState<number>(initial.year);
  const [viewMonth, setViewMonth] = useState<number>(initial.monthZeroIndexed);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => {
    if (trades.length > 0) {
      const sorted = [...trades].sort((a, b) => b.dateTime.localeCompare(a.dateTime));
      return extractDateKey(sorted[0].dateTime);
    }
    return getUgandaDateKey();
  });

  const weeks = useMemo(
    () => buildCalendarMonth(viewYear, viewMonth, trades),
    [viewYear, viewMonth, trades]
  );

  const monthStats = useMemo(() => {
    let net = 0;
    let totalTrades = 0;
    let greenDays = 0;
    let redDays = 0;
    for (const w of weeks) {
      for (const d of w.days) {
        if (!d.isCurrentMonth || d.tradeCount === 0) continue;
        net += d.netPnl;
        totalTrades += d.tradeCount;
        if (d.netPnl > 0) greenDays += 1;
        if (d.netPnl < 0) redDays += 1;
      }
    }
    return {
      net: Number(net.toFixed(2)),
      totalTrades,
      greenDays,
      redDays,
    };
  }, [weeks]);

  const selectedDay = useMemo(() => {
    for (const w of weeks) {
      const found = w.days.find((d) => d.dateKey === selectedDateKey);
      if (found) return found;
    }
    return null;
  }, [weeks, selectedDateKey]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-5">
      {/* Month Header & Monthly Totals */}
      <section className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#090D16] border border-slate-800 text-slate-300 hover:text-white"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h2 className="text-base sm:text-lg font-bold text-white px-2 min-w-[155px] text-center">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </h2>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#090D16] border border-slate-800 text-slate-300 hover:text-white"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-5 text-right font-mono tabular-nums">
          <div>
            <p className="text-[11px] text-slate-400 font-sans">Month Net PnL</p>
            <p
              className={`text-base font-bold ${
                monthStats.net > 0
                  ? 'text-emerald-400'
                  : monthStats.net < 0
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {formatCurrencySigned(monthStats.net)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400 font-sans">Days (G/R)</p>
            <p className="text-sm font-semibold text-white">
              <span className="text-emerald-400">{monthStats.greenDays}</span>
              <span className="text-slate-500 mx-1">/</span>
              <span className="text-rose-400">{monthStats.redDays}</span>
            </p>
          </div>
        </div>
      </section>

      {/* Calendar Grid */}
      <section className="rounded-2xl bg-[#111827] border border-[#1E293B] p-3 sm:p-4 space-y-2">
        {/* Weekday Header */}
        <div className="grid grid-cols-7 lg:grid-cols-8 gap-1.5 text-center">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-1 text-[11px] font-semibold text-slate-400">
              {day}
            </div>
          ))}
          <div className="hidden lg:block py-1 text-[11px] font-semibold text-slate-400">
            Week
          </div>
        </div>

        {/* Weeks */}
        <div className="space-y-2" data-testid="calendar-grid">
          {weeks.map((week) => (
            <div key={week.weekNumber} className="space-y-1">
              <div className="grid grid-cols-7 lg:grid-cols-8 gap-1.5">
                {week.days.map((day) => {
                  const hasTrades = day.tradeCount > 0;
                  const isProfit = hasTrades && day.netPnl > 0;
                  const isLoss = hasTrades && day.netPnl < 0;
                  const isSelected = day.dateKey === selectedDateKey;
                  const isTodayUganda = day.dateKey === ugandaTodayKey;

                  let cellClasses =
                    'bg-[#090D16] border-slate-800/70 text-slate-300 hover:border-slate-600';
                  if (!day.isCurrentMonth) {
                    cellClasses = 'bg-[#090D16]/40 border-slate-900 text-slate-600';
                  } else if (isProfit) {
                    cellClasses =
                      'bg-emerald-500/15 border-emerald-500/40 text-emerald-100 hover:border-emerald-400';
                  } else if (isLoss) {
                    cellClasses =
                      'bg-rose-500/15 border-rose-500/40 text-rose-100 hover:border-rose-400';
                  } else if (isTodayUganda) {
                    cellClasses =
                      'bg-[#090D16] border-emerald-500/50 text-emerald-300 hover:border-emerald-400';
                  }

                  const rounded = Math.round(day.netPnl);
                  const absRounded = Math.abs(rounded);
                  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
                  const compactPnl =
                    absRounded >= 1000
                      ? `${sign}$${(absRounded / 1000).toFixed(1)}k`
                      : `${sign}$${absRounded}`;

                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      onClick={() => setSelectedDateKey(day.dateKey)}
                      aria-label={`${day.dateKey}${isTodayUganda ? ' (Today in Uganda)' : ''}: ${day.tradeCount} trades, ${formatCurrencySigned(
                        day.netPnl
                      )}`}
                      className={`min-h-[58px] sm:min-h-[76px] rounded-xl border p-1 sm:p-2 flex flex-col justify-between text-left transition-colors ${cellClasses} ${
                        isSelected ? 'ring-2 ring-white/80' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-[11px] sm:text-xs font-semibold font-mono tabular-nums">
                          {day.dayNumber}
                        </span>
                        {hasTrades ? (
                          <span className="text-[9px] sm:text-[10px] font-mono tabular-nums text-slate-400">
                            {day.tradeCount}t
                          </span>
                        ) : isTodayUganda ? (
                          <span className="text-[9px] font-semibold text-emerald-400">EAT</span>
                        ) : null}
                      </div>

                      {hasTrades ? (
                        <span
                          className={`text-[9.5px] sm:text-xs font-bold font-mono tabular-nums tracking-tighter sm:tracking-normal whitespace-nowrap ${
                            isProfit
                              ? 'text-emerald-400'
                              : isLoss
                              ? 'text-rose-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {compactPnl}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-700">—</span>
                      )}
                    </button>
                  );
                })}

                {/* Desktop Weekly Total Cell */}
                <div className="hidden lg:flex min-h-[76px] rounded-xl bg-[#090D16] border border-[#1E293B] p-2 flex-col justify-between">
                  <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                    W{week.weekNumber} · {week.weeklyTradeCount}t
                  </span>
                  <span
                    className={`text-xs font-bold font-mono tabular-nums ${
                      week.weeklyPnl > 0
                        ? 'text-emerald-400'
                        : week.weeklyPnl < 0
                        ? 'text-rose-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {week.weeklyTradeCount > 0
                      ? formatCurrencySigned(week.weeklyPnl)
                      : '$0.00'}
                  </span>
                </div>
              </div>

              {/* Mobile Weekly Total Strip */}
              {week.weeklyTradeCount > 0 && (
                <div className="lg:hidden flex items-center justify-between px-2 py-1 text-[11px] text-slate-400">
                  <span className="tabular-nums">
                    Week {week.weekNumber} ({week.weeklyTradeCount}{' '}
                    {week.weeklyTradeCount === 1 ? 'trade' : 'trades'})
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      week.weeklyPnl > 0
                        ? 'text-emerald-400'
                        : week.weeklyPnl < 0
                        ? 'text-rose-400'
                        : 'text-slate-300'
                    }`}
                  >
                    {formatCurrencySigned(week.weeklyPnl)}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Selected Day Trades */}
      <section className="space-y-3" aria-label="Selected day trades">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Trades on <span className="font-mono tabular-nums">{selectedDateKey}</span>
          </h3>
          {selectedDay && selectedDay.tradeCount > 0 && (
            <span
              className={`text-sm font-bold font-mono tabular-nums ${
                selectedDay.netPnl > 0
                  ? 'text-emerald-400'
                  : selectedDay.netPnl < 0
                  ? 'text-rose-400'
                  : 'text-slate-300'
              }`}
            >
              {formatCurrencySigned(selectedDay.netPnl)}
            </span>
          )}
        </div>

        {!selectedDay || selectedDay.trades.length === 0 ? (
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-5 text-sm text-slate-400">
            No trades logged on {selectedDateKey}. Tap any highlighted day above to review its setups.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3" data-testid="selected-day-trades">
            {selectedDay.trades.map((trade) => {
              const isWin = trade.pnl > 0 || trade.outcome === 'Win';
              const isLoss = trade.pnl < 0 || trade.outcome === 'Loss';
              return (
                <button
                  key={trade.id}
                  type="button"
                  onClick={() => onSelectTrade(trade)}
                  className="w-full text-left rounded-2xl bg-[#111827] border border-[#1E293B] hover:border-slate-700 p-4 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-white tracking-tight">
                        {trade.pair}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold tracking-wider uppercase ${
                          trade.direction === 'Buy'
                            ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                            : 'bg-rose-500/12 border-rose-500/25 text-rose-300'
                        }`}
                      >
                        {trade.direction}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold tracking-wider uppercase ${
                          isWin
                            ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                            : isLoss
                            ? 'bg-rose-500/12 border-rose-500/25 text-rose-300'
                            : 'bg-slate-500/15 border-slate-500/25 text-slate-300'
                        }`}
                      >
                        {trade.outcome === 'Breakeven' ? 'BE' : trade.outcome}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-2">
                      <span className="px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-500/20 text-[10px] font-medium text-sky-300">
                        {trade.setupTag}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-800/80 border border-[#1E293B] text-[10px] font-medium text-slate-300">
                        {trade.session}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <p
                      className={`text-sm font-bold ${
                        isWin
                          ? 'text-emerald-400'
                          : isLoss
                          ? 'text-rose-400'
                          : 'text-slate-200'
                      }`}
                    >
                      {formatCurrencySigned(trade.pnl)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      1:{trade.riskReward.toFixed(2)} R:R
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
