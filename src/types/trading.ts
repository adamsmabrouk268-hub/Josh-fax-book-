export type TradeDirection = 'Buy' | 'Sell';
export type TradeOutcome = 'Win' | 'Loss' | 'Breakeven';
export type TradingSession =
  | 'Asian'
  | 'London Killzone'
  | 'New York Killzone'
  | 'Weekend/Crypto';

export type SmcSetupTag =
  | 'Demand Zone'
  | 'Supply Zone'
  | 'FVG'
  | 'Order Block'
  | 'Liquidity Sweep'
  | 'BOS Retest';

export type TraderEmotion = 'Calm' | 'Confident' | 'FOMO' | 'Revenge';

export interface DisciplineChecklist {
  htfAligned: boolean;
  liquiditySwept: boolean;
  zoneMitigated: boolean;
  riskManaged: boolean;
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
  dateTime: string; // YYYY-MM-DDTHH:mm
  outcome: TradeOutcome;
  pnl: number;
  session: TradingSession;
  setupTag: SmcSetupTag;
  emotion: TraderEmotion;
  checklist: DisciplineChecklist;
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
