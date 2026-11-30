import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarMonth,
  buildEquityCurveData,
  buildSetupTagPerformance,
  buildTradesCsv,
  calculateConfluenceScore,
  calculatePartialTradeSummary,
  calculatePositionSize,
  calculateRiskReward,
  computeJournalMetrics,
  evaluateDailyLossGuard,
  filterTradesByPair,
  formatCurrencySigned,
  inferTradingSession,
  normalizePairSymbol,
} from './tradingMath';
import {
  getCurrentUgandaSession,
  getUgandaDateParts,
  getUgandaKillzoneStatus,
} from './ugandaTime';
import {
  detectPairFromPrompt,
  parseJkAnalysisBlocks,
  parseTradeSetupFromText,
} from './jkSetupParser';
import type { TradeRecord } from '../types/trading';

test('calculateRiskReward accurately computes XAUUSD, FX 5-digit, and BTC ratios', () => {
  const gold = calculateRiskReward('XAUUSD', 'Buy', 2650.5, 2645.5, 2665.5);
  assert.equal(gold.isValidGeometry, true);
  assert.equal(gold.ratio, 3);
  assert.equal(gold.formatted, '1:3.00');
  assert.equal(gold.riskPips, 50);
  assert.equal(gold.rewardPips, 150);

  const eurusd = calculateRiskReward('EURUSD', 'Sell', 1.085, 1.0865, 1.0805);
  assert.equal(eurusd.isValidGeometry, true);
  assert.equal(eurusd.ratio, 3);
  assert.equal(eurusd.riskPips, 15);
  assert.equal(eurusd.rewardPips, 45);

  const btc = calculateRiskReward('BTC', 'Buy', 94200, 93700, 95450);
  assert.equal(btc.isValidGeometry, true);
  assert.equal(btc.ratio, 2.5);
  assert.equal(btc.formatted, '1:2.50');

  const bad = calculateRiskReward('GBPUSD', 'Buy', 1.265, 1.268, 1.27);
  assert.equal(bad.isValidGeometry, false);
  assert.match(bad.warning ?? '', /Stop Loss must be below Entry/);
});

test('computeJournalMetrics, filterTradesByPair, and buildEquityCurveData compute accurate KPIs', () => {
  const sample: TradeRecord[] = [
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
      checklist: {
        htfAligned: true,
        liquiditySwept: false,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
    },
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
      checklist: {
        htfAligned: true,
        liquiditySwept: true,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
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
      checklist: {
        htfAligned: true,
        liquiditySwept: true,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
    },
  ];

  const metrics = computeJournalMetrics(sample);
  assert.equal(metrics.totalTrades, 3);
  assert.equal(metrics.wins, 2);
  assert.equal(metrics.losses, 1);
  assert.equal(metrics.winRate, 66.7);
  assert.equal(metrics.netPnl, 800);
  assert.equal(metrics.profitFactor, 4.2);
  assert.equal(metrics.avgRR, 2.67);
  assert.equal(metrics.expectancy, 266.67);
  assert.equal(metrics.avgWin, 525);
  assert.equal(metrics.avgLoss, 250);
  assert.equal(metrics.maxDrawdown, 250);
  assert.equal(computeJournalMetrics([]).profitFactor, 0);
  assert.equal(computeJournalMetrics([]).expectancy, 0);
  assert.equal(computeJournalMetrics([]).maxDrawdown, 0);

  assert.equal(normalizePairSymbol('BTCUSD'), 'BTC');
  assert.equal(filterTradesByPair(sample, 'BTC').length, 1);
  assert.equal(filterTradesByPair(sample, 'XAUUSD').length, 1);
  assert.equal(filterTradesByPair(sample, 'All').length, 3);

  // Equity curve sorted chronologically: 0 -> +750 -> +500 -> +800
  const curve = buildEquityCurveData(sample);
  assert.equal(curve.length, 4);
  assert.equal(curve[0].cumulativePnl, 0);
  assert.equal(curve[1].cumulativePnl, 750);
  assert.equal(curve[2].cumulativePnl, 500);
  assert.equal(curve[3].cumulativePnl, 800);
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
      checklist: {
        htfAligned: true,
        liquiditySwept: true,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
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
      checklist: {
        htfAligned: false,
        liquiditySwept: false,
        zoneMitigated: true,
        killzoneTiming: false,
        rrValid: true,
      },
    },
  ];

  const weeks = buildCalendarMonth(2026, 10, trades);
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

test('ugandaTime computes Africa/Kampala (EAT, UTC+3) time, killzones, and countdown accurately', () => {
  const midnightCross = new Date('2026-11-29T22:30:00Z'); // 01:30 EAT
  const eatMidnight = getUgandaDateParts(midnightCross);
  assert.equal(eatMidnight.dateKey, '2026-11-30');
  assert.equal(eatMidnight.dateTimeInput, '2026-11-30T01:30');
  assert.equal(eatMidnight.time24, '01:30:00');
  assert.equal(getCurrentUgandaSession(midnightCross, 'XAUUSD'), 'Asian');

  const offPreLondon = new Date('2026-11-30T05:30:00Z'); // 08:30 EAT
  const kzPreLondon = getUgandaKillzoneStatus(offPreLondon);
  assert.equal(kzPreLondon.status, 'Off-Session');
  assert.equal(kzPreLondon.nextKillzoneName, 'London Killzone');
  assert.equal(kzPreLondon.countdownText, '1h 30m');

  const londonInstant = new Date('2026-11-30T08:15:45Z'); // 11:15 EAT
  const kzLondon = getUgandaKillzoneStatus(londonInstant);
  assert.equal(kzLondon.status, 'London Killzone');
  assert.equal(kzLondon.isKillzoneActive, true);
  assert.equal(kzLondon.nextKillzoneName, 'New York Killzone');
  assert.equal(kzLondon.countdownText, '3h 45m');

  const nyInstant = new Date('2026-11-30T13:00:00Z'); // 16:00 EAT
  const kzNy = getUgandaKillzoneStatus(nyInstant);
  assert.equal(kzNy.status, 'New York Killzone');
  assert.equal(kzNy.isKillzoneActive, true);
  assert.equal(kzNy.nextKillzoneName, 'London Killzone');
  assert.equal(kzNy.countdownText, '18h 0m');

  assert.equal(inferTradingSession('2026-11-30T11:30', 'XAUUSD'), 'London Killzone');
  assert.equal(inferTradingSession('2026-11-30T16:15', 'EURUSD'), 'New York Killzone');
  assert.equal(inferTradingSession('2026-11-30T04:45', 'GBPUSD'), 'Asian');
  assert.equal(inferTradingSession('2026-11-29T14:00', 'BTC'), 'Weekend/Crypto');
});

test('calculateConfluenceScore grades setups A+, B, and C accurately', () => {
  const aPlus = calculateConfluenceScore({
    htfAligned: true,
    liquiditySwept: true,
    zoneMitigated: true,
    killzoneTiming: true,
    rrValid: true,
  });
  assert.equal(aPlus.grade, 'A+');
  assert.equal(aPlus.score, 5);

  const bGrade = calculateConfluenceScore({
    htfAligned: true,
    liquiditySwept: true,
    zoneMitigated: true,
    killzoneTiming: false,
    rrValid: true,
  });
  assert.equal(bGrade.grade, 'B');
  assert.equal(bGrade.score, 4);

  const cGrade = calculateConfluenceScore({
    htfAligned: true,
    liquiditySwept: false,
    zoneMitigated: false,
    killzoneTiming: false,
    rrValid: true,
  });
  assert.equal(cGrade.grade, 'C');
  assert.equal(cGrade.score, 2);
});

test('evaluateDailyLossGuard triggers on max daily dollar loss or max loss count', () => {
  const today = '2026-11-30';
  const trades: TradeRecord[] = [
    {
      id: 't1',
      pair: 'XAUUSD',
      direction: 'Buy',
      entryPrice: 2650,
      stopLoss: 2645,
      takeProfit: 2665,
      lotSize: 0.4,
      riskReward: 3,
      dateTime: '2026-11-30T10:30',
      outcome: 'Loss',
      pnl: -200,
      session: 'London Killzone',
      setupTag: 'FVG',
      emotion: 'Calm',
      checklist: {
        htfAligned: true,
        liquiditySwept: true,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
    },
    {
      id: 't2',
      pair: 'EURUSD',
      direction: 'Sell',
      entryPrice: 1.085,
      stopLoss: 1.0865,
      takeProfit: 1.0805,
      lotSize: 1.0,
      riskReward: 3,
      dateTime: '2026-11-30T15:15',
      outcome: 'Loss',
      pnl: -150,
      session: 'New York Killzone',
      setupTag: 'Order Block',
      emotion: 'FOMO',
      checklist: {
        htfAligned: true,
        liquiditySwept: false,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
    },
  ];

  const guard = evaluateDailyLossGuard(trades, today, {
    maxDailyLoss: 300,
    maxLossesPerDay: 2,
  });
  assert.equal(guard.isTriggered, true);
  assert.equal(guard.hitMaxLossAmount, true);
  assert.equal(guard.hitMaxLossCount, true);
  assert.equal(guard.todayDrawdown, 350);
  assert.equal(guard.todayLossCount, 2);

  const safeOtherDay = evaluateDailyLossGuard(trades, '2026-12-01', {
    maxDailyLoss: 300,
    maxLossesPerDay: 2,
  });
  assert.equal(safeOtherDay.isTriggered, false);
});

test('calculatePositionSize computes exact MT5 lot sizes for Gold, FX, and BTC', () => {
  // XAUUSD: $10,000 * 1% = $100 risk, $5 stop (50 pips) -> 100 / (5 * 100) = 0.20 lots
  const gold = calculatePositionSize({
    pair: 'XAUUSD',
    accountBalance: 10000,
    riskPercent: 1,
    entryPrice: 2650,
    stopLoss: 2645,
  });
  assert.equal(gold.isValid, true);
  assert.equal(gold.lotSize, 0.2);
  assert.equal(gold.riskAmount, 100);
  assert.equal(gold.stopPips, 50);

  // EURUSD: $10,000 * 1% = $100 risk, 10 pips (0.0010) -> 1.00 lot
  const fx = calculatePositionSize({
    pair: 'EURUSD',
    accountBalance: 10000,
    riskPercent: 1,
    entryPrice: 1.085,
    stopLoss: 1.084,
  });
  assert.equal(fx.isValid, true);
  assert.equal(fx.lotSize, 1);
  assert.equal(fx.stopPips, 10);

  // BTC: $10,000 * 1% = $100 risk, $500 stop -> 0.20 lots
  const btc = calculatePositionSize({
    pair: 'BTC',
    accountBalance: 10000,
    riskPercent: 1,
    entryPrice: 95000,
    stopLoss: 94500,
  });
  assert.equal(btc.isValid, true);
  assert.equal(btc.lotSize, 0.2);
});

test('buildTradesCsv produces RFC-4180 CSV with required trade columns', () => {
  const csv = buildTradesCsv([
    {
      id: 'csv-1',
      pair: 'XAUUSD',
      direction: 'Buy',
      entryPrice: 2650.5,
      stopLoss: 2645.5,
      takeProfit: 2665.5,
      lotSize: 0.4,
      riskReward: 3,
      dateTime: '2026-11-30T11:15',
      outcome: 'Win',
      pnl: 600,
      session: 'London Killzone',
      setupTag: 'FVG',
      setupGrade: 'A+',
      confluenceScore: 5,
      emotion: 'Calm',
      checklist: {
        htfAligned: true,
        liquiditySwept: true,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
      notes: 'Swept Asian low, clean "FVG" fill',
    },
  ]);

  const lines = csv.split('\r\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^Pair,Direction,Date \(EAT\),Outcome,Net PnL \(\$\),R:R,Setup Grade/);
  assert.match(lines[1], /^XAUUSD,Buy,2026-11-30 11:15 EAT,Win,600\.00,1:3\.00,A\+,5\/5,FVG/);
  assert.match(lines[1], /"Swept Asian low, clean ""FVG"" fill"$/);
});

test('parseTradeSetupFromText extracts Pair, Direction, Entry, SL, and TP from JK replies', () => {
  const reply = `
    1. Market Structure & Bias
    H4 bullish BOS on XAUUSD after sweeping Asian session sell-side liquidity into a fresh 15m Fair Value Gap.

    Trade Setup Levels:
    Pair: XAUUSD
    Direction: Buy
    Entry: 2642.50
    Stop Loss: 2636.00
    Take Profit: 2662.00
  `;
  const setup = parseTradeSetupFromText(reply, 'XAUUSD');
  assert.ok(setup);
  assert.equal(setup.pair, 'XAUUSD');
  assert.equal(setup.direction, 'Buy');
  assert.equal(setup.entryPrice, 2642.5);
  assert.equal(setup.stopLoss, 2636);
  assert.equal(setup.takeProfit, 2662);
  assert.equal(setup.setupTag, 'FVG');

  // Non-setup reply returns null cleanly
  assert.equal(parseTradeSetupFromText('Wait for London Killzone sweep before entering.', 'EURUSD'), null);
});

test('buildSetupTagPerformance aggregates Win Rate and Net PnL per SMC setup tag', () => {
  const sample: TradeRecord[] = [
    {
      id: 'st-1',
      pair: 'XAUUSD',
      direction: 'Buy',
      entryPrice: 2650,
      stopLoss: 2645,
      takeProfit: 2665,
      lotSize: 0.2,
      riskReward: 3,
      dateTime: '2026-11-28T10:30',
      outcome: 'Win',
      pnl: 300,
      session: 'London Killzone',
      setupTag: 'FVG',
      emotion: 'Calm',
      checklist: {
        htfAligned: true,
        liquiditySwept: true,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
    },
    {
      id: 'st-2',
      pair: 'XAUUSD',
      direction: 'Buy',
      entryPrice: 2655,
      stopLoss: 2650,
      takeProfit: 2670,
      lotSize: 0.2,
      riskReward: 3,
      dateTime: '2026-11-29T11:00',
      outcome: 'Loss',
      pnl: -100,
      session: 'London Killzone',
      setupTag: 'FVG',
      emotion: 'Calm',
      checklist: {
        htfAligned: true,
        liquiditySwept: false,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
    },
    {
      id: 'st-3',
      pair: 'EURUSD',
      direction: 'Sell',
      entryPrice: 1.085,
      stopLoss: 1.0865,
      takeProfit: 1.0805,
      lotSize: 0.5,
      riskReward: 3,
      dateTime: '2026-11-30T15:30',
      outcome: 'Win',
      pnl: 450,
      session: 'New York Killzone',
      setupTag: 'Order Block',
      emotion: 'Confident',
      checklist: {
        htfAligned: true,
        liquiditySwept: true,
        zoneMitigated: true,
        killzoneTiming: true,
        rrValid: true,
      },
    },
  ];

  const stats = buildSetupTagPerformance(sample);
  assert.equal(stats.length, 2);
  assert.equal(stats[0].setupTag, 'Order Block');
  assert.equal(stats[0].netPnl, 450);
  assert.equal(stats[0].winRate, 100);
  assert.equal(stats[1].setupTag, 'FVG');
  assert.equal(stats[1].netPnl, 200);
  assert.equal(stats[1].winRate, 50);
  assert.equal(stats[1].tradeCount, 2);
});

test('parseJkAnalysisBlocks formats SMC breakdown into four structured cards', () => {
  const analysis = `Here is your London Killzone XAUUSD breakdown:

1. Overall Market Structure & Bias
- H4 trend is bullish with a clean BOS above 2658.

2. High-Probability Demand & Supply Zones
- H1 Demand sits at 2645.50 - 2650.50.

3. Unmitigated Order Blocks & Fair Value Gaps
- M15 OB + FVG overlap at 2649.00.

4. Liquidity Pools & Sweeps
- Sell-side liquidity resting below Asian low at 2652.00.

5. Execution Plan & Session Context
- Enter on M5 CHoCH inside 2649.00 during London Killzone (10:00 EAT).

Trade Setup Levels:
Pair: XAUUSD
Direction: Buy
Entry: 2649.00
Stop Loss: 2644.50
Take Profit: 2662.50`;

  const parsed = parseJkAnalysisBlocks(analysis);
  assert.ok(parsed);
  assert.equal(parsed.intro, 'Here is your London Killzone XAUUSD breakdown:');
  assert.equal(parsed.blocks.length, 4);
  assert.deepEqual(
    parsed.blocks.map((b) => b.key),
    ['structure', 'zones', 'liquidity', 'execution']
  );
  assert.equal(parsed.blocks[1].items.length, 2); // Merged Demand/Supply + OB/FVG cleanly

  // Casual short reply returns null
  assert.equal(parseJkAnalysisBlocks('Nice patience Josh, let London open first.'), null);
});

test('calculatePartialTradeSummary accurately computes TP1 + Runner PnL, outcome, and blended R:R', () => {
  // 50% closed at TP1 (+$250, 2R) + 50% runner stopped at Breakeven ($0, 0R) => +$250 Win, blended 1.00R
  const beRunner = calculatePartialTradeSummary({
    direction: 'Buy',
    entryPrice: 2650,
    stopLoss: 2645,
    takeProfit: 2665,
    tp1Price: 2660,
    partialClosePercent: 50,
    tp1Pnl: 250,
    runnerOutcome: 'Breakeven',
    runnerPnl: 999, // ignored when Breakeven
  });
  assert.equal(beRunner.totalPnl, 250);
  assert.equal(beRunner.outcome, 'Win');
  assert.equal(beRunner.effectiveRR, 1);
  assert.equal(beRunner.label, '50% TP1 + BE Runner');

  // 70% closed at TP1 (+$210, 2R) + 30% runner hits TP2 (+$180, 4R) => +$390 Win, blended 2.60R
  const tp2Hit = calculatePartialTradeSummary({
    direction: 'Buy',
    entryPrice: 2650,
    stopLoss: 2645,
    takeProfit: 2670,
    tp1Price: 2660,
    partialClosePercent: 70,
    tp1Pnl: 210,
    runnerOutcome: 'TP2 Hit',
    runnerPnl: 180,
  });
  assert.equal(tp2Hit.totalPnl, 390);
  assert.equal(tp2Hit.outcome, 'Win');
  assert.equal(tp2Hit.effectiveRR, 2.6);

  // 50% closed at TP1 (+$60, 1R) + 50% runner hits SL (-$100, -1R) => -$40 Loss, blended 0R
  const runnerStopped = calculatePartialTradeSummary({
    direction: 'Sell',
    entryPrice: 1.085,
    stopLoss: 1.086,
    takeProfit: 1.082,
    tp1Price: 1.084,
    partialClosePercent: 50,
    tp1Pnl: 60,
    runnerOutcome: 'Stopped Out',
    runnerPnl: -100,
  });
  assert.equal(runnerStopped.totalPnl, -40);
  assert.equal(runnerStopped.outcome, 'Loss');
  assert.equal(runnerStopped.effectiveRR, 0);
});

test('detectPairFromPrompt automatically detects XAUUSD, BTC, EURUSD, and GBPUSD', () => {
  assert.equal(detectPairFromPrompt('Check this Gold H4 demand zone near 2650'), 'XAUUSD');
  assert.equal(detectPairFromPrompt('Analyze xauusd London sweep'), 'XAUUSD');
  assert.equal(detectPairFromPrompt('Bitcoin liquidity resting above 96000'), 'BTC');
  assert.equal(detectPairFromPrompt('Map EUR/USD M15 FVG setup'), 'EURUSD');
  assert.equal(detectPairFromPrompt('Cable swept Asian lows'), 'GBPUSD');
  assert.equal(detectPairFromPrompt('Wait for NY open confirmation'), undefined);
});


