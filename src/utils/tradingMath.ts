import type {
  PairFilter,
  RunnerOutcome,
  TradeDirection,
  TradeOutcome,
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
  expectancy: number; // Average expected net USD per trade
  avgWin: number;
  avgLoss: number;
  maxDrawdown: number; // Peak-to-trough max drawdown in USD (positive magnitude)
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
      expectancy: 0,
      avgWin: 0,
      avgLoss: 0,
      maxDrawdown: 0,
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
    if (t.outcome === 'Win' || (t.outcome !== 'Loss' && t.pnl > 0)) {
      wins += 1;
    } else if (t.outcome === 'Loss' || t.pnl < 0) {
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
  const expectancy = Number((netPnl / totalTrades).toFixed(2));
  const avgWin = wins > 0 ? Number((grossProfit / wins).toFixed(2)) : 0;
  const avgLoss = losses > 0 ? Number((grossLoss / losses).toFixed(2)) : 0;

  // Peak-to-trough Max Drawdown ($) chronologically along the equity curve
  const toEpoch = (val: TradeRecord['createdAt']): number => {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const parsed = Date.parse(val);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  };
  const chronological = [...trades].sort((a, b) => {
    const dtCompare = a.dateTime.localeCompare(b.dateTime);
    if (dtCompare !== 0) return dtCompare;
    return toEpoch(a.createdAt) - toEpoch(b.createdAt);
  });

  let running = 0;
  let peak = 0;
  let maxDrawdown = 0;
  for (const t of chronological) {
    running = Number((running + t.pnl).toFixed(2));
    if (running > peak) {
      peak = running;
    }
    const dd = peak - running;
    if (dd > maxDrawdown) {
      maxDrawdown = dd;
    }
  }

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
    expectancy,
    avgWin,
    avgLoss,
    maxDrawdown: Number(maxDrawdown.toFixed(2)),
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

// --- 1. Cumulative Equity Curve (Recharts) ---

export interface EquityCurvePoint {
  index: number;
  label: string;
  dateTime: string;
  pair: string;
  tradePnl: number;
  cumulativePnl: number;
}

export function buildEquityCurveData(trades: TradeRecord[]): EquityCurvePoint[] {
  if (trades.length === 0) return [];
  const toEpoch = (val: TradeRecord['createdAt']): number => {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const parsed = Date.parse(val);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  };
  const chronological = [...trades].sort((a, b) => {
    const dtCompare = a.dateTime.localeCompare(b.dateTime);
    if (dtCompare !== 0) return dtCompare;
    return toEpoch(a.createdAt) - toEpoch(b.createdAt);
  });
  let running = 0;

  const points: EquityCurvePoint[] = [
    {
      index: 0,
      label: 'Start',
      dateTime: '',
      pair: '',
      tradePnl: 0,
      cumulativePnl: 0,
    },
  ];

  chronological.forEach((trade, i) => {
    running = Number((running + trade.pnl).toFixed(2));
    const dateKey = extractDateKey(trade.dateTime);
    const shortLabel = dateKey ? dateKey.slice(5) : `#${i + 1}`;
    points.push({
      index: i + 1,
      label: shortLabel,
      dateTime: trade.dateTime,
      pair: trade.pair,
      tradePnl: Number(trade.pnl.toFixed(2)),
      cumulativePnl: running,
    });
  });

  return points;
}

// --- 2. SMC Confluence Score & A+ / B / C Setup Grade ---

export interface ConfluenceResult {
  score: number;
  maxScore: number;
  grade: 'A+' | 'B' | 'C';
  label: string;
}

export function calculateConfluenceScore(
  checklist: TradeRecord['checklist']
): ConfluenceResult {
  const killzone = checklist.killzoneTiming ?? false;
  const rr = checklist.rrValid ?? checklist.riskManaged ?? false;

  const checks = [
    Boolean(checklist.htfAligned),
    Boolean(checklist.liquiditySwept),
    Boolean(checklist.zoneMitigated),
    Boolean(killzone),
    Boolean(rr),
  ];

  const score = checks.filter(Boolean).length;
  if (score === 5) {
    return { score, maxScore: 5, grade: 'A+', label: 'A+ High-Conviction' };
  }
  if (score >= 3) {
    return { score, maxScore: 5, grade: 'B', label: 'B Standard Setup' };
  }
  return { score, maxScore: 5, grade: 'C', label: 'C Low Confluence' };
}

export function getTradeSetupGrade(trade: TradeRecord): ConfluenceResult {
  if (trade.setupGrade && typeof trade.confluenceScore === 'number') {
    const label =
      trade.setupGrade === 'A+'
        ? 'A+ High-Conviction'
        : trade.setupGrade === 'B'
        ? 'B Standard Setup'
        : 'C Low Confluence';
    return {
      score: trade.confluenceScore,
      maxScore: 5,
      grade: trade.setupGrade,
      label,
    };
  }
  return calculateConfluenceScore(trade.checklist);
}

// --- 3. Daily Drawdown & Loss Guard ---

export interface DailyLossGuardStatus {
  todayDateKey: string;
  todayTradeCount: number;
  todayNetPnl: number;
  todayDrawdown: number;
  todayLossCount: number;
  hitMaxLossAmount: boolean;
  hitMaxLossCount: boolean;
  isTriggered: boolean;
  reasons: string[];
}

export function evaluateDailyLossGuard(
  trades: TradeRecord[],
  todayDateKey: string,
  config: { maxDailyLoss: number; maxLossesPerDay: number }
): DailyLossGuardStatus {
  const todayTrades = trades.filter((t) => extractDateKey(t.dateTime) === todayDateKey);
  let todayNetPnl = 0;
  let todayLossCount = 0;

  for (const t of todayTrades) {
    todayNetPnl += t.pnl;
    if (t.outcome === 'Loss' || t.pnl < 0) {
      todayLossCount += 1;
    }
  }

  const roundedNet = Number(todayNetPnl.toFixed(2));
  const todayDrawdown = roundedNet < 0 ? Number(Math.abs(roundedNet).toFixed(2)) : 0;

  const hitMaxLossAmount = config.maxDailyLoss > 0 && todayDrawdown >= config.maxDailyLoss;
  const hitMaxLossCount = config.maxLossesPerDay > 0 && todayLossCount >= config.maxLossesPerDay;

  const reasons: string[] = [];
  if (hitMaxLossAmount) {
    reasons.push(`Daily net loss ($${todayDrawdown.toFixed(2)}) reached your $${config.maxDailyLoss.toFixed(2)} limit`);
  }
  if (hitMaxLossCount) {
    reasons.push(`Daily losing trades (${todayLossCount}) reached your ${config.maxLossesPerDay}-loss limit`);
  }

  return {
    todayDateKey,
    todayTradeCount: todayTrades.length,
    todayNetPnl: roundedNet,
    todayDrawdown,
    todayLossCount,
    hitMaxLossAmount,
    hitMaxLossCount,
    isTriggered: hitMaxLossAmount || hitMaxLossCount,
    reasons,
  };
}

// --- 4. Quick MT5 Lot Size Calculator ---

export interface PositionSizeResult {
  isValid: boolean;
  lotSize: number;
  riskAmount: number;
  stopDistance: number;
  stopPips: number;
  pipUnitLabel: string;
  contractSizeLabel: string;
  error: string | null;
}

export function calculatePositionSize(params: {
  pair: string;
  accountBalance: number;
  riskPercent: number;
  entryPrice: number;
  stopLoss: number;
}): PositionSizeResult {
  const { multiplier, label } = getPipMultiplier(params.pair);
  const normalized = normalizePairSymbol(params.pair);

  if (!Number.isFinite(params.accountBalance) || params.accountBalance <= 0) {
    return {
      isValid: false,
      lotSize: 0,
      riskAmount: 0,
      stopDistance: 0,
      stopPips: 0,
      pipUnitLabel: label,
      contractSizeLabel: '',
      error: 'Enter an account balance above $0.',
    };
  }
  if (!Number.isFinite(params.riskPercent) || params.riskPercent <= 0 || params.riskPercent > 100) {
    return {
      isValid: false,
      lotSize: 0,
      riskAmount: 0,
      stopDistance: 0,
      stopPips: 0,
      pipUnitLabel: label,
      contractSizeLabel: '',
      error: 'Enter a Risk % between 0.1 and 100.',
    };
  }
  if (!Number.isFinite(params.entryPrice) || params.entryPrice <= 0 || !Number.isFinite(params.stopLoss) || params.stopLoss <= 0) {
    return {
      isValid: false,
      lotSize: 0,
      riskAmount: 0,
      stopDistance: 0,
      stopPips: 0,
      pipUnitLabel: label,
      contractSizeLabel: '',
      error: 'Enter valid Entry and Stop Loss prices.',
    };
  }

  const stopDistance = Math.abs(params.entryPrice - params.stopLoss);
  if (stopDistance === 0) {
    return {
      isValid: false,
      lotSize: 0,
      riskAmount: 0,
      stopDistance: 0,
      stopPips: 0,
      pipUnitLabel: label,
      contractSizeLabel: '',
      error: 'Stop Loss must differ from Entry Price.',
    };
  }

  const riskAmount = Number(((params.accountBalance * params.riskPercent) / 100).toFixed(2));
  let valuePerPriceUnitPerLot: number;
  let contractSizeLabel: string;

  if (normalized === 'XAUUSD' || normalized.includes('XAU')) {
    valuePerPriceUnitPerLot = 100; // 100 oz per 1.00 MT5 Gold lot
    contractSizeLabel = '100 oz / lot';
  } else if (normalized === 'BTC' || normalized.includes('BTC') || normalized.includes('ETH')) {
    valuePerPriceUnitPerLot = 1; // 1 coin per 1.00 MT5 Crypto lot
    contractSizeLabel = '1 BTC / lot';
  } else if (normalized.includes('JPY')) {
    valuePerPriceUnitPerLot = 100000 / params.entryPrice;
    contractSizeLabel = '100k units / lot';
  } else {
    valuePerPriceUnitPerLot = 100000; // 100,000 units per standard FX lot ($10/pip)
    contractSizeLabel = '100k units / lot';
  }

  const rawLots = riskAmount / (stopDistance * valuePerPriceUnitPerLot);
  // Floor to standard MT5 0.01 lot step so trader never exceeds intended risk
  const lotSize = Math.max(0.01, Math.floor(rawLots * 100) / 100);
  const stopPips = Number((stopDistance * multiplier).toFixed(1));

  return {
    isValid: true,
    lotSize: Number(lotSize.toFixed(2)),
    riskAmount,
    stopDistance,
    stopPips,
    pipUnitLabel: label,
    contractSizeLabel,
    error: null,
  };
}

// --- 5. CSV Journal Export ---

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTradesCsv(trades: TradeRecord[]): string {
  const headers = [
    'Pair',
    'Direction',
    'Date (EAT)',
    'Outcome',
    'Net PnL ($)',
    'R:R',
    'Setup Grade',
    'Confluence Score',
    'Setup Tag',
    'Session',
    'Entry Price',
    'Stop Loss',
    'Take Profit',
    'Lot Size',
    'Partial Close',
    'Emotion',
    'Notes',
  ];

  const sorted = [...trades].sort((a, b) => b.dateTime.localeCompare(a.dateTime));
  const rows = sorted.map((trade) => {
    const confluence = getTradeSetupGrade(trade);
    const partialSummary = trade.isPartialClose
      ? `${trade.partialClosePercent ?? 50}% TP1 (${formatCurrencySigned(
          trade.tp1Pnl ?? 0
        )}) · Runner ${trade.runnerOutcome ?? 'Breakeven'} (${formatCurrencySigned(
          trade.runnerPnl ?? 0
        )})`
      : 'Full Close';
    return [
      trade.pair,
      trade.direction,
      `${trade.dateTime.replace('T', ' ')} EAT`,
      trade.outcome,
      trade.pnl.toFixed(2),
      `1:${trade.riskReward.toFixed(2)}`,
      confluence.grade,
      `${confluence.score}/5`,
      trade.setupTag,
      trade.session,
      formatPriceByPair(trade.entryPrice, trade.pair),
      trade.stopLoss > 0 ? formatPriceByPair(trade.stopLoss, trade.pair) : '',
      trade.takeProfit > 0 ? formatPriceByPair(trade.takeProfit, trade.pair) : '',
      trade.lotSize.toFixed(2),
      partialSummary,
      trade.emotion,
      trade.notes ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}

// --- 7. Partial Close / Runner Calculation ---

export interface PartialTradeSummary {
  totalPnl: number;
  outcome: TradeOutcome;
  effectiveRR: number;
  tp1Weight: number;
  runnerWeight: number;
  label: string;
}

export function calculatePartialTradeSummary(params: {
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  tp1Price: number;
  partialClosePercent: number;
  tp1Pnl: number;
  runnerOutcome: RunnerOutcome;
  runnerPnl: number;
}): PartialTradeSummary {
  const clampedPct = Math.min(99, Math.max(1, Number(params.partialClosePercent) || 50));
  const tp1Weight = clampedPct / 100;
  const runnerWeight = (100 - clampedPct) / 100;

  const cleanTp1Pnl = Number.isFinite(params.tp1Pnl) ? params.tp1Pnl : 0;
  const cleanRunnerPnl =
    params.runnerOutcome === 'Breakeven'
      ? 0
      : Number.isFinite(params.runnerPnl)
      ? params.runnerPnl
      : 0;

  const totalPnl = Number((cleanTp1Pnl + cleanRunnerPnl).toFixed(2));
  const outcome: TradeOutcome =
    totalPnl > 0 ? 'Win' : totalPnl < 0 ? 'Loss' : 'Breakeven';

  // Calculate blended effective R:R when valid risk geometry exists
  let effectiveRR = 0;
  const isBuy = params.direction === 'Buy';
  const slValid =
    params.entryPrice > 0 &&
    params.stopLoss > 0 &&
    (isBuy ? params.stopLoss < params.entryPrice : params.stopLoss > params.entryPrice);

  if (slValid) {
    const riskDist = Math.abs(params.entryPrice - params.stopLoss);
    if (riskDist > 0) {
      const tp1Valid =
        params.tp1Price > 0 &&
        (isBuy ? params.tp1Price > params.entryPrice : params.tp1Price < params.entryPrice);
      const tp2Valid =
        params.takeProfit > 0 &&
        (isBuy ? params.takeProfit > params.entryPrice : params.takeProfit < params.entryPrice);

      const tp1R = tp1Valid ? Math.abs(params.tp1Price - params.entryPrice) / riskDist : 0;
      let runnerR = 0;
      if (params.runnerOutcome === 'TP2 Hit' && tp2Valid) {
        runnerR = Math.abs(params.takeProfit - params.entryPrice) / riskDist;
      } else if (params.runnerOutcome === 'Stopped Out') {
        runnerR = -1;
      } else {
        runnerR = 0;
      }

      const blended = tp1Weight * tp1R + runnerWeight * runnerR;
      effectiveRR = Number(Math.max(0, blended).toFixed(2));
    }
  }

  const runnerShort =
    params.runnerOutcome === 'Breakeven'
      ? 'BE Runner'
      : params.runnerOutcome === 'TP2 Hit'
      ? 'TP2 Hit'
      : params.runnerOutcome === 'Running'
      ? 'Runner Live'
      : 'Runner SL';

  return {
    totalPnl,
    outcome,
    effectiveRR,
    tp1Weight,
    runnerWeight,
    label: `${clampedPct}% TP1 + ${runnerShort}`,
  };
}

// --- 6. Performance by SMC Setup Tag (Win Rate % & Net PnL $) ---

export interface SetupTagPerformance {
  setupTag: string;
  shortLabel: string;
  tradeCount: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  netPnl: number;
}

const SHORT_SETUP_LABELS: Record<string, string> = {
  'Demand Zone': 'Demand',
  'Supply Zone': 'Supply',
  FVG: 'FVG',
  'Order Block': 'Order Block',
  'Liquidity Sweep': 'Liq. Sweep',
  'BOS Retest': 'BOS Retest',
};

export function buildSetupTagPerformance(trades: TradeRecord[]): SetupTagPerformance[] {
  if (trades.length === 0) return [];

  const grouped = new Map<
    string,
    { wins: number; losses: number; breakevens: number; netPnl: number; count: number }
  >();

  for (const trade of trades) {
    const tag = trade.setupTag || 'FVG';
    const current = grouped.get(tag) ?? {
      wins: 0,
      losses: 0,
      breakevens: 0,
      netPnl: 0,
      count: 0,
    };
    current.count += 1;
    current.netPnl += trade.pnl;
    if (trade.outcome === 'Win' || (trade.outcome !== 'Loss' && trade.pnl > 0)) {
      current.wins += 1;
    } else if (trade.outcome === 'Loss' || trade.pnl < 0) {
      current.losses += 1;
    } else {
      current.breakevens += 1;
    }
    grouped.set(tag, current);
  }

  return Array.from(grouped.entries())
    .map(([setupTag, stats]) => {
      const decided = stats.wins + stats.losses;
      const winRate =
        decided > 0
          ? Number(((stats.wins / decided) * 100).toFixed(1))
          : stats.count > 0
          ? Number(((stats.wins / stats.count) * 100).toFixed(1))
          : 0;
      return {
        setupTag,
        shortLabel: SHORT_SETUP_LABELS[setupTag] ?? setupTag,
        tradeCount: stats.count,
        wins: stats.wins,
        losses: stats.losses,
        breakevens: stats.breakevens,
        winRate,
        netPnl: Number(stats.netPnl.toFixed(2)),
      };
    })
    .sort((a, b) => {
      if (b.netPnl !== a.netPnl) return b.netPnl - a.netPnl;
      return b.tradeCount - a.tradeCount;
    });
}


