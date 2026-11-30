export type TradeDirection = 'Buy' | 'Sell';
export type TradeOutcome = 'Win' | 'Loss' | 'Breakeven';
export type TradingSession =
  | 'Asian'
  | 'London Killzone'
  | 'New York Killzone'
  | 'Weekend/Crypto';

export type LiveKillzoneStatus =
  | 'Asian'
  | 'London Killzone'
  | 'New York Killzone'
  | 'Off-Session';

export type SmcSetupTag =
  | 'Demand Zone'
  | 'Supply Zone'
  | 'FVG'
  | 'Order Block'
  | 'Liquidity Sweep'
  | 'BOS Retest';

export type SetupGrade = 'A+' | 'B' | 'C';

export type TraderEmotion = 'Calm' | 'Confident' | 'FOMO' | 'Revenge';

export type RunnerOutcome = 'Breakeven' | 'TP2 Hit' | 'Stopped Out' | 'Running';

export type DailyBiasDirection = 'Bullish' | 'Bearish' | 'Neutral';

export interface DailyBiasNote {
  dateKey: string; // YYYY-MM-DD (Uganda EAT)
  bias: DailyBiasDirection;
  htfNotes: string;
  newsReminders: string;
}

export interface DisciplineChecklist {
  htfAligned: boolean;
  liquiditySwept: boolean;
  zoneMitigated: boolean;
  killzoneTiming: boolean;
  rrValid: boolean;
  /** Legacy field preserved for backward compatibility with older records */
  riskManaged?: boolean;
}

export interface RiskGuardSettings {
  maxDailyLoss: number; // USD positive threshold, 0 disables
  maxLossesPerDay: number; // Integer count threshold, 0 disables
}

export interface JkSetupHandoff {
  pair: string;
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  lotSize?: number;
  setupTag?: SmcSetupTag;
  notes?: string;
}

export interface TradeRecord {
  id: string;
  userId?: string;
  pair: string;
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  lotSize: number;
  riskReward: number;
  dateTime: string; // YYYY-MM-DDTHH:mm (Uganda EAT)
  outcome: TradeOutcome;
  pnl: number;
  session: TradingSession;
  setupTag: SmcSetupTag;
  setupGrade?: SetupGrade;
  confluenceScore?: number;
  emotion: TraderEmotion;
  checklist: DisciplineChecklist;
  isPartialClose?: boolean;
  partialClosePercent?: number; // 1–99 (% closed at TP1)
  tp1Price?: number;
  tp1Pnl?: number;
  runnerOutcome?: RunnerOutcome;
  runnerPnl?: number;
  beforeScreenshot?: string;
  afterScreenshot?: string;
  notes?: string;
  createdAt?: string | number;
  updatedAt?: string | number;
}

export interface JkChatMessage {
  id: string;
  userId?: string;
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
  pairContext?: string;
  thinkingUsed?: boolean;
  createdAt: number;
}

export interface Mt5ExtractedTrade {
  pair: string;
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  lotSize: number;
  dateTime: string;
  pnl: number;
  outcome: TradeOutcome;
  summary?: string;
}

export type AppTab = 'journal' | 'log' | 'jk' | 'calendar';
export type PairFilter = 'All' | 'XAUUSD' | 'BTC' | 'EURUSD' | 'GBPUSD';
