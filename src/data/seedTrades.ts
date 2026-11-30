import type { JkChatMessage } from '../types/trading';

export function createInitialJkMessages(): JkChatMessage[] {
  return [
    {
      id: 'jk-welcome-1',
      role: 'assistant',
      text: `Ready when you are, Josh. Drop a TradingView or MT5 chart screenshot for XAUUSD, BTC, EURUSD, or GBPUSD — or ask about a session setup — and I'll map out HTF structure, unmitigated Order Blocks, FVGs, liquidity pools, and exact invalidation levels.`,
      pairContext: 'XAUUSD',
      thinkingUsed: true,
      createdAt: Date.now(),
    },
  ];
}
