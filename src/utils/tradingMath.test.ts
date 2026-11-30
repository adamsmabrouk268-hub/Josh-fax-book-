import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarMonth,
  calculateRiskReward,
  computeJournalMetrics,
  filterTradesByPair,
  formatCurrencySigned,
  inferTradingSession,
  normalizePairSymbol,
} from './tradingMath';
import { getCurrentUgandaSession, getUgandaDateParts } from './ugandaTime';
import type { TradeRecord } from '../types/trading';

test('calculateRiskReward accurately computes XAUUSD, FX 5-digit, and BTC ratios', () => {
  // XAUUSD Buy: Entry 2650.50, SL 2645.50 (50 pips), TP 2665.50 (150 pips) => 1:3.00
  const gold = calculateRiskReward('XAUUSD', 'Buy', 2650.5, 2645.5, 2665.5);
  assert.equal(gold.isValidGeometry, true);
  assert.equal(gold.ratio, 3);
  assert.equal(gold.formatted, '1:3.00');
  assert.equal(gold.riskPips, 50);
  assert.equal(gold.rewardPips, 150);

  // EURUSD Sell: Entry 1.08500, SL 1.08650 (15 pips), TP 1.08050 (45 pips) => 1:3.00
  const eurusd = calculateRiskReward('EURUSD', 'Sell', 1.085, 1.0865, 1.0805);
  assert.equal(eurusd.isValidGeometry, true);
  assert.equal(eurusd.ratio, 3);
  assert.equal(eurusd.riskPips, 15);
  assert.equal(eurusd.rewardPips, 45);

  // BTC Buy: Entry 94200, SL 93700 (500 pts), TP 95450 (1250 pts) => 1:2.50
  const btc = calculateRiskReward('BTC', 'Buy', 94200, 93700, 95450);
  assert.equal(btc.isValidGeometry, true);
  assert.equal(btc.ratio, 2.5);
  assert.equal(btc.formatted, '1:2.50');

  // Invalid geometry warning when Buy SL is above Entry
  const bad = calculateRiskReward('GBPUSD', 'Buy', 1.265, 1.268, 1.27);
  assert.equal(bad.isValidGeometry, false);
  assert.match(bad.warning ?? '', /Stop Loss must be below Entry/);
});

test('computeJournalMetrics and filterTradesByPair compute accurate KPIs', () => {
  const sample: TradeRecord[] = [
    {
      id: '1',
      pair: 'XAUUSD',
      direction: 'Buy',
      entryPrice: 2640,
      stopLoss: 2635,
      takeProfit: 2655,
      lotSize: 0.5,
      riskReward: 3,
      dateTime: '2026-11-10T09:30',
      outcome: 'Win',
      pnl: 750,
      session: 'London Killzone',
      setupTag: 'FVG',
      emotion: 'Calm',
      checklist: { htfAligned: true, liquiditySwept: true, zoneMitigated: true, riskManaged: true },
    },
    {
      id: '2',
      pair: 'BTCUSD',
      direction: 'Sell',
      entryPrice: 95000,
      stopLoss: 95500,
      takeProfit: 93500,
      lotSize: 0.2,
      riskReward: 3,
      dateTime: '2026-11-10T14:00',
      outcome: 'Loss',
      pnl: -250,
      session: 'New York Killzone',
      setupTag: 'Order Block',
      emotion: 'Confident',
      checklist: { htfAligned: true, liquiditySwept: false, zoneMitigated: true, riskManaged: true },
    },
    {
      id: '3',
      pair: 'EURUSD',
      direction: 'Buy',
      entryPrice: 1.082,
      stopLoss: 1.0805,
      takeProfit: 1.085,
      lotSize: 1.0,
      riskReward: 2,
      dateTime: '2026-11-12T08:15',
      outcome: 'Win',
      pnl: 300,
      session: 'London Killzone',
      setupTag: 'Liquidity Sweep',
      emotion: 'Calm',
      checklist: { htfAligned: true, liquiditySwept: true, zoneMitigated: true, riskManaged: true },
    },
  ];

  const metrics = computeJournalMetrics(sample);
  assert.equal(metrics.totalTrades, 3);
  assert.equal(metrics.wins, 2);
  assert.equal(metrics.losses, 1);
  assert.equal(metrics.winRate, 66.7);
  assert.equal(metrics.netPnl, 800);
  assert.equal(metrics.profitFactor, 4.2); // (750+300)/250 = 4.2
  assert.equal(metrics.avgRR, 2.67);

  assert.equal(normalizePairSymbol('BTCUSD'), 'BTC');
  assert.equal(filterTradesByPair(sample, 'BTC').length, 1);
  assert.equal(filterTradesByPair(sample, 'XAUUSD').length, 1);
  assert.equal(filterTradesByPair(sample, 'All').length, 3);
  assert.equal(computeJournalMetrics([]).profitFactor, 0);
});

test('buildCalendarMonth aggregates daily and weekly PnL cleanly', () => {
  const trades: TradeRecord[] = [
    {
      id: '1',
      pair: 'XAUUSD',
      direction: 'Buy',
      entryPrice: 2640,
      stopLoss: 2635,
      takeProfit: 2655,
      lotSize: 0.5,
      riskReward: 3,
      dateTime: '2026-11-10T09:30',
      outcome: 'Win',
      pnl: 500,
      session: 'London Killzone',
      setupTag: 'FVG',
      emotion: 'Calm',
      checklist: { htfAligned: true, liquiditySwept: true, zoneMitigated: true, riskManaged: true },
    },
    {
      id: '2',
      pair: 'EURUSD',
      direction: 'Sell',
      entryPrice: 1.085,
      stopLoss: 1.086,
      takeProfit: 1.083,
      lotSize: 1,
      riskReward: 2,
      dateTime: '2026-11-10T15:00',
      outcome: 'Loss',
      pnl: -150,
      session: 'New York Killzone',
      setupTag: 'Supply Zone',
      emotion: 'FOMO',
      checklist: { htfAligned: false, liquiditySwept: false, zoneMitigated: true, riskManaged: true },
    },
  ];

  const weeks = buildCalendarMonth(2026, 10, trades); // November 2026 (0-indexed = 10)
  const day10 = weeks.flatMap((w) => w.days).find((d) => d.dateKey === '2026-11-10');
  assert.ok(day10);
  assert.equal(day10.tradeCount, 2);
  assert.equal(day10.netPnl, 350);

  const weekWithDay10 = weeks.find((w) => w.days.some((d) => d.dateKey === '2026-11-10'));
  assert.ok(weekWithDay10);
  assert.equal(weekWithDay10.weeklyPnl, 350);
  assert.equal(weekWithDay10.weeklyTradeCount, 2);
  assert.equal(formatCurrencySigned(-125.5), '-$125.50');
  assert.equal(formatCurrencySigned(420), '+$420.00');
});

test('ugandaTime computes Africa/Kampala (EAT, UTC+3) time and sessions accurately', () => {
  // 2026-11-29 22:30 UTC == 2026-11-30 01:30 EAT (Monday in Kampala)
  const midnightCross = new Date('2026-11-29T22:30:00Z');
  const eatMidnight = getUgandaDateParts(midnightCross);
  assert.equal(eatMidnight.dateKey, '2026-11-30');
  assert.equal(eatMidnight.dateTimeInput, '2026-11-30T01:30');
  assert.equal(eatMidnight.time24, '01:30:00');
  assert.equal(eatMidnight.weekday, 'Mon');
  assert.equal(eatMidnight.isWeekend, false);
  assert.equal(getCurrentUgandaSession(midnightCross, 'XAUUSD'), 'Asian');

  // 2026-11-30 08:15:45 UTC == 2026-11-30 11:15:45 EAT (London Killzone in Kampala)
  const londonInstant = new Date('2026-11-30T08:15:45Z');
  const eatLondon = getUgandaDateParts(londonInstant);
  assert.equal(eatLondon.dateTimeInput, '2026-11-30T11:15');
  assert.equal(eatLondon.time24, '11:15:45');
  assert.equal(getCurrentUgandaSession(londonInstant, 'XAUUSD'), 'London Killzone');

  // EAT session inference from YYYY-MM-DDTHH:mm strings (Uganda local time)
  assert.equal(inferTradingSession('2026-11-30T11:30', 'XAUUSD'), 'London Killzone');
  assert.equal(inferTradingSession('2026-11-30T16:15', 'EURUSD'), 'New York Killzone');
  assert.equal(inferTradingSession('2026-11-30T04:45', 'GBPUSD'), 'Asian');
  assert.equal(inferTradingSession('2026-11-29T14:00', 'BTC'), 'Weekend/Crypto');
});
