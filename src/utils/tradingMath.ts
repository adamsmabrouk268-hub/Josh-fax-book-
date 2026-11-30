import type {
  PairFilter,
  TradeDirection,
  TradeRecord,
  TradingSession,
} from '../types/trading';
import {
  getSessionFromUgandaHourAndDay,
  getUgandaDateParts,
  parseToUgandaDateParts,
} from './ugandaTime';

export interface RiskRewardResult {
  ratio: number;
  formatted: string;
  riskDistance: number;
  rewardDistance: number;
  riskPips: number;
  rewardPips: number;
  pipUnitLabel: string;
  isValidGeometry: boolean;
  warning: string | null;
}

export interface JournalMetrics {
  totalTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  netPnl: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null; // null represents infinite (zero losses with profit)
  avgRR: number;
}

export interface CalendarDaySummary {
  dateKey: string; // YYYY-MM-DD
  dayNumber: number;
  isCurrentMonth: boolean;
  netPnl: number;
  tradeCount: number;
  wins: number;
  losses: number;
  trades: TradeRecord[];
}

export interface CalendarWeekRow {
  weekNumber: number;
  days: CalendarDaySummary[];
  weeklyPnl: number;
  weeklyTradeCount: number;
}

export function normalizePairSymbol(rawPair: string): string {
  const cleaned = rawPair.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned === 'BTCUSD' || cleaned === 'BTCUSDT' || cleaned === 'XBTUSD') {
    return 'BTC';
  }
  if (cleaned === 'GOLD') {
    return 'XAUUSD';
  }
  return cleaned || 'XAUUSD';
}

export function getPipMultiplier(pair: string): { multiplier: number; label: string; decimals: number } {
  const normalized = normalizePairSymbol(pair);
  if (normalized === 'XAUUSD' || normalized.includes('XAU')) {
    return { multiplier: 10, label: 'pips', decimals: 2 };
  }
  if (normalized === 'BTC' || normalized.includes('BTC') || normalized.includes('ETH')) {
    return { multiplier: 1, label: 'pts', decimals: 2 };
  }
  if (normalized.includes('JPY')) {
    return { multiplier: 100, label: 'pips', decimals: 3 };
  }
  // Standard 5-digit FX majors like EURUSD, GBPUSD
  return { multiplier: 10000, label: 'pips', decimals: 5 };
}

export function calculateRiskReward(
  pair: string,
  direction: TradeDirection,
  entryPrice: number,
  stopLoss: number,
  takeProfit: number
): RiskRewardResult {
  const { multiplier, label } = getPipMultiplier(pair);

  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    return {
      ratio: 0,
      formatted: '—',
      riskDistance: 0,
      rewardDistance: 0,
      riskPips: 0,
      rewardPips: 0,
      pipUnitLabel: label,
      isValidGeometry: false,
      warning: 'Enter a valid entry price.',
    };
  }

  if (!Number.isFinite(stopLoss) || stopLoss <= 0 || !Number.isFinite(takeProfit) || takeProfit <= 0) {
    return {
      ratio: 0,
      formatted: '—',
      riskDistance: 0,
      rewardDistance: 0,
      riskPips: 0,
      rewardPips: 0,
      pipUnitLabel: label,
      isValidGeometry: false,
      warning: null,
    };
  }

  const isBuy = direction === 'Buy';
  const slValid = isBuy ? stopLoss < entryPrice : stopLoss > entryPrice;
  const tpValid = isBuy ? takeProfit > entryPrice : takeProfit < entryPrice;

  if (!slValid) {
    return {
      ratio: 0,
      formatted: 'Invalid SL',
      riskDistance: 0,
      rewardDistance: 0,
      riskPips: 0,
      rewardPips: 0,
      pipUnitLabel: label,
      isValidGeometry: false,
      warning: isBuy
        ? 'For a Buy, Stop Loss must be below Entry Price.'
        : 'For a Sell, Stop Loss must be above Entry Price.',
    };
  }

  if (!tpValid) {
    return {
      ratio: 0,
      formatted: 'Invalid TP',
      riskDistance: 0,
      rewardDistance: 0,
      riskPips: 0,
      rewardPips: 0,
      pipUnitLabel: label,
      isValidGeometry: false,
      warning: isBuy
        ? 'For a Buy, Take Profit must be above Entry Price.'
        : 'For a Sell, Take Profit must be below Entry Price.',
    };
  }

  const riskDistance = Math.abs(entryPrice - stopLoss);
  const rewardDistance = Math.abs(takeProfit - entryPrice);

  if (riskDistance === 0) {
    return {
      ratio: 0,
      formatted: '—',
      riskDistance: 0,
      rewardDistance: 0,
      riskPips: 0,
      rewardPips: 0,
      pipUnitLabel: label,
      isValidGeometry: false,
      warning: 'Stop Loss cannot equal Entry Price.',
    };
  }

  const ratio = Number((rewardDistance / riskDistance).toFixed(2));
  const riskPips = Number((riskDistance * multiplier).toFixed(1));
  const rewardPips = Number((rewardDistance * multiplier).toFixed(1));

  return {
    ratio,
    formatted: `1:${ratio.toFixed(2)}`,
    riskDistance,
    rewardDistance,
    riskPips,
    rewardPips,
    pipUnitLabel: label,
    isValidGeometry: true,
    warning: null,
  };
}

export function filterTradesByPair(trades: TradeRecord[], filter: PairFilter): TradeRecord[] {
  if (filter === 'All') {
    return trades;
  }
  const target = normalizePairSymbol(filter);
  return trades.filter((t) => normalizePairSymbol(t.pair) === target);
}

export function computeJournalMetrics(trades: TradeRecord[]): JournalMetrics {
  const totalTrades = trades.length;
  if (totalTrades === 0) {
    return {
      totalTrades: 0,
      wins: 0,
      losses: 0,
      breakevens: 0,
      winRate: 0,
      netPnl: 0,
      grossProfit: 0,
      grossLoss: 0,
      profitFactor: 0,
      avgRR: 0,
    };
  }

  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let netPnl = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let rrSum = 0;
  let rrCount = 0;

  for (const t of trades) {
    netPnl += t.pnl;
    if (t.outcome === 'Win') {
      wins += 1;
    } else if (t.outcome === 'Loss') {
      losses += 1;
    } else {
      breakevens += 1;
    }

    if (t.pnl > 0) {
      grossProfit += t.pnl;
    } else if (t.pnl < 0) {
      grossLoss += Math.abs(t.pnl);
    }

    if (Number.isFinite(t.riskReward) && t.riskReward > 0) {
      rrSum += t.riskReward;
      rrCount += 1;
    }
  }

  const decided = wins + losses;
  const winRate = decided > 0 ? Number(((wins / decided) * 100).toFixed(1)) : 0;
  const profitFactor =
    grossLoss > 0
      ? Number((grossProfit / grossLoss).toFixed(2))
      : grossProfit > 0
      ? null
      : 0;
  const avgRR = rrCount > 0 ? Number((rrSum / rrCount).toFixed(2)) : 0;

  return {
    totalTrades,
    wins,
    losses,
    breakevens,
    winRate,
    netPnl: Number(netPnl.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    grossLoss: Number(grossLoss.toFixed(2)),
    profitFactor,
    avgRR,
  };
}

export function extractDateKey(dateTime: string): string {
  const match = dateTime.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) {
    return match[1];
  }
  const parsed = new Date(dateTime);
  if (!Number.isNaN(parsed.getTime())) {
    return getUgandaDateParts(parsed).dateKey;
  }
  return '';
}

export function buildCalendarMonth(
  year: number,
  monthZeroIndexed: number,
  trades: TradeRecord[]
): CalendarWeekRow[] {
  const tradesByDay = new Map<string, TradeRecord[]>();
  for (const trade of trades) {
    const key = extractDateKey(trade.dateTime);
    if (!key) continue;
    const list = tradesByDay.get(key) ?? [];
    list.push(trade);
    tradesByDay.set(key, list);
  }

  const firstOfMonth = new Date(year, monthZeroIndexed, 1);
  const startDayOfWeek = firstOfMonth.getDay(); // 0 = Sun
  const gridStart = new Date(year, monthZeroIndexed, 1 - startDayOfWeek);

  const lastOfMonth = new Date(year, monthZeroIndexed + 1, 0);
  const totalDaysNeeded = startDayOfWeek + lastOfMonth.getDate();
  const totalWeeks = Math.ceil(totalDaysNeeded / 7);

  const weeks: CalendarWeekRow[] = [];

  for (let w = 0; w < totalWeeks; w++) {
    const days: CalendarDaySummary[] = [];
    let weeklyPnl = 0;
    let weeklyTradeCount = 0;

    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + w * 7 + d
      );
      const y = cellDate.getFullYear();
      const m = String(cellDate.getMonth() + 1).padStart(2, '0');
      const dayNum = cellDate.getDate();
      const dayStr = String(dayNum).padStart(2, '0');
      const dateKey = `${y}-${m}-${dayStr}`;
      const isCurrentMonth = cellDate.getMonth() === monthZeroIndexed;

      const dayTrades = tradesByDay.get(dateKey) ?? [];
      let netPnl = 0;
      let wins = 0;
      let losses = 0;
      for (const dt of dayTrades) {
        netPnl += dt.pnl;
        if (dt.outcome === 'Win') wins += 1;
        if (dt.outcome === 'Loss') losses += 1;
      }

      const roundedDayPnl = Number(netPnl.toFixed(2));
      if (isCurrentMonth) {
        weeklyPnl += roundedDayPnl;
        weeklyTradeCount += dayTrades.length;
      }

      days.push({
        dateKey,
        dayNumber: dayNum,
        isCurrentMonth,
        netPnl: roundedDayPnl,
        tradeCount: dayTrades.length,
        wins,
        losses,
        trades: dayTrades,
      });
    }

    weeks.push({
      weekNumber: w + 1,
      days,
      weeklyPnl: Number(weeklyPnl.toFixed(2)),
      weeklyTradeCount,
    });
  }

  return weeks;
}

export function inferTradingSession(dateTime: string, pair: string): TradingSession {
  const normalized = normalizePairSymbol(pair);
  const isCrypto = normalized === 'BTC' || normalized.includes('BTC') || normalized.includes('ETH');
  const eatParts = parseToUgandaDateParts(dateTime);
  if (eatParts) {
    return getSessionFromUgandaHourAndDay(eatParts.hour, eatParts.isWeekend, isCrypto);
  }
  return isCrypto ? 'Weekend/Crypto' : 'New York Killzone';
}

export function formatCurrencySigned(value: number): string {
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value > 0) return `+$${abs}`;
  if (value < 0) return `-$${abs}`;
  return `$${abs}`;
}

export function formatPriceByPair(price: number, pair: string): string {
  if (!Number.isFinite(price)) return '—';
  const { decimals } = getPipMultiplier(pair);
  return price.toFixed(decimals);
}
