import type { JkSetupHandoff, SmcSetupTag, TradeDirection } from '../types/trading';
import { normalizePairSymbol } from './tradingMath';

function parsePriceToken(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[$,\s]/g, '');
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function extractLabeledPrice(text: string, patterns: RegExp[]): number | null {
  for (const regex of patterns) {
    const match = text.match(regex);
    if (match) {
      // If a price range like "2642.50 - 2644.50" is matched, take the first actionable level or midpoint
      const first = parsePriceToken(match[1]);
      if (first !== null) {
        return first;
      }
    }
  }
  return null;
}

function detectSetupTag(text: string): SmcSetupTag | undefined {
  const lower = text.toLowerCase();
  if (lower.includes('liquidity sweep') || lower.includes('sweep of')) return 'Liquidity Sweep';
  if (lower.includes('fair value gap') || /\bfvg\b/.test(lower)) return 'FVG';
  if (lower.includes('order block') || /\bob\b/.test(lower)) return 'Order Block';
  if (lower.includes('demand zone') || lower.includes('fresh demand')) return 'Demand Zone';
  if (lower.includes('supply zone') || lower.includes('fresh supply')) return 'Supply Zone';
  if (lower.includes('bos retest') || lower.includes('break of structure')) return 'BOS Retest';
  return undefined;
}

export function detectPairFromPrompt(text: string): string | undefined {
  if (!text || !text.trim()) return undefined;
  const upper = text.toUpperCase();
  if (/\b(XAUUSD|XAU\/USD|GOLD)\b/.test(upper)) return 'XAUUSD';
  if (/\b(BTCUSD|BTCUSDT|BTC\/USD|BTC|BITCOIN)\b/.test(upper)) return 'BTC';
  if (/\b(EURUSD|EUR\/USD|EURO)\b/.test(upper)) return 'EURUSD';
  if (/\b(GBPUSD|GBP\/USD|CABLE|GU)\b/.test(upper)) return 'GBPUSD';
  return undefined;
}

function detectPair(text: string, fallbackPair?: string): string {
  const pairLine = text.match(/(?:pair|instrument|symbol)\s*[:\-]\s*\*?\*?([A-Z]{3,8})\*?\*?/i);
  if (pairLine?.[1]) {
    return normalizePairSymbol(pairLine[1]);
  }
  const knownMatch = text.match(/\b(XAUUSD|BTCUSD|BTCUSDT|BTC|EURUSD|GBPUSD|GOLD)\b/i);
  if (knownMatch?.[1]) {
    return normalizePairSymbol(knownMatch[1]);
  }
  if (fallbackPair && fallbackPair !== 'All' && fallbackPair !== 'Auto') {
    return normalizePairSymbol(fallbackPair);
  }
  return 'XAUUSD';
}

/**
 * Parses actionable Entry, Stop Loss, and Take Profit levels from JK Assistant's response
 * so Josh can hand off a chart analysis straight into the Manual Entry form in one tap.
 */
export function parseTradeSetupFromText(
  text: string,
  pairContext?: string
): JkSetupHandoff | null {
  if (!text || text.trim().length < 10) return null;

  // Strip markdown emphasis asterisks/backticks for resilient matching
  const clean = text.replace(/[*`]/g, '');

  const entryPrice = extractLabeledPrice(clean, [
    /(?:potential\s+)?entry(?:\s+zone|\s+price|\s+level)?\s*[:\-]\s*~?\$?([\d,]+(?:\.\d+)?)/i,
    /\bentry\s+(?:at|near|around)\s+~?\$?([\d,]+(?:\.\d+)?)/i,
  ]);

  const stopLoss = extractLabeledPrice(clean, [
    /(?:invalidation\s*\/?\s*)?(?:stop\s*loss|sl)(?:\s*\([^)]*\))?\s*[:\-]\s*~?\$?([\d,]+(?:\.\d+)?)/i,
    /invalidation(?:\s+level|\s+price)?(?:\s*\(?(?:sl|stop\s*loss)\)?)?\s*[:\-]\s*~?\$?([\d,]+(?:\.\d+)?)/i,
  ]);

  const takeProfit = extractLabeledPrice(clean, [
    /(?:take\s*profit|tp\s*1?|target\s*1?)(?:\s*\([^)]*\))?\s*[:\-]\s*~?\$?([\d,]+(?:\.\d+)?)/i,
    /\btp\s*[:\-]\s*~?\$?([\d,]+(?:\.\d+)?)/i,
  ]);

  if (entryPrice === null || stopLoss === null || takeProfit === null) {
    return null;
  }

  // Validate directional geometry to reject accidental/nonsensical number captures
  let direction: TradeDirection;
  const dirMatch = clean.match(/(?:direction|bias|setup)\s*[:\-]\s*(buy|sell|long|short|bullish|bearish)/i);
  if (dirMatch?.[1]) {
    const token = dirMatch[1].toLowerCase();
    direction = token === 'sell' || token === 'short' || token === 'bearish' ? 'Sell' : 'Buy';
  } else {
    direction = takeProfit > entryPrice ? 'Buy' : 'Sell';
  }

  // Ensure geometry agrees with direction (auto-align if explicit bias text disagreed with price levels)
  const validBuy = stopLoss < entryPrice && takeProfit > entryPrice;
  const validSell = stopLoss > entryPrice && takeProfit < entryPrice;
  if (direction === 'Buy' && !validBuy) {
    if (validSell) {
      direction = 'Sell';
    } else {
      return null;
    }
  } else if (direction === 'Sell' && !validSell) {
    if (validBuy) {
      direction = 'Buy';
    } else {
      return null;
    }
  }

  const pair = detectPair(clean, pairContext);
  const setupTag = detectSetupTag(clean);

  // Extract a crisp first summary line for notes
  const summaryLines = clean
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[-=]+$/.test(l));
  const noteExcerpt = summaryLines.slice(0, 3).join(' ').slice(0, 320);

  return {
    pair,
    direction,
    entryPrice,
    stopLoss,
    takeProfit,
    setupTag,
    notes: `JK Analysis Handoff: ${noteExcerpt}`,
  };
}

// --- Structured JK SMC Analysis Card Parser ---

export type JkAnalysisBlockKey = 'structure' | 'zones' | 'liquidity' | 'execution';

export interface JkAnalysisBlock {
  key: JkAnalysisBlockKey;
  title: string;
  items: string[];
}

export interface ParsedJkAnalysis {
  intro?: string;
  blocks: JkAnalysisBlock[];
}

const SECTION_META: Record<JkAnalysisBlockKey, string> = {
  structure: 'Market Structure',
  zones: 'Order Blocks / FVGs / S&D Zones',
  liquidity: 'Liquidity',
  execution: 'Entry / SL / TP',
};

function classifyHeading(line: string): JkAnalysisBlockKey | null {
  const cleaned = line
    .replace(/^#{1,4}\s*/, '')
    .replace(/^\d+[\).\s-]+/, '')
    .replace(/[*_`]/g, '')
    .replace(/:$/, '')
    .trim();

  if (cleaned.length < 4 || cleaned.length > 90) return null;

  const lower = cleaned.toLowerCase();

  // Reject bullet lines that just mention keywords inside a normal sentence
  if (/^[-•]\s/.test(line.trim())) return null;

  if (
    lower.includes('market structure') ||
    lower.includes('structure & bias') ||
    lower.includes('htf bias') ||
    lower.includes('overall trend')
  ) {
    return 'structure';
  }
  if (
    lower.includes('demand & supply') ||
    lower.includes('supply & demand') ||
    lower.includes('order block') ||
    lower.includes('fair value gap') ||
    /\bfvg\b/.test(lower) ||
    /\bs&d\b/.test(lower) ||
    lower.includes('imbalance')
  ) {
    return 'zones';
  }
  if (lower.includes('liquidity') || lower.includes('inducement') || lower.includes('sweep')) {
    return 'liquidity';
  }
  if (
    lower.includes('execution plan') ||
    lower.includes('entry / sl / tp') ||
    lower.includes('entry/sl/tp') ||
    lower.includes('key levels') ||
    lower.includes('trade setup levels') ||
    lower.includes('setup levels') ||
    lower.includes('entry & targets')
  ) {
    return 'execution';
  }

  return null;
}

function cleanBulletText(raw: string): string {
  return raw
    .replace(/^[-•*]\s+/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`/g, '')
    .trim();
}

/**
 * Splits JK's SMC analysis response into clean scannable cards for:
 * Market Structure, Order Blocks / FVGs / S&D Zones, Liquidity, and Entry / SL / TP.
 * Returns null for short conversational replies that do not contain multi-section SMC analysis.
 */
export function parseJkAnalysisBlocks(text: string): ParsedJkAnalysis | null {
  if (!text || text.trim().length < 40) return null;

  const lines = text.split(/\r?\n/);
  const introLines: string[] = [];
  const buckets: Record<JkAnalysisBlockKey, string[]> = {
    structure: [],
    zones: [],
    liquidity: [],
    execution: [],
  };
  const order: JkAnalysisBlockKey[] = [];
  let activeKey: JkAnalysisBlockKey | null = null;
  let insideRawLevels = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Detect the machine-readable "Trade Setup Levels:" footer block
    if (/^\*{0,2}trade\s+setup\s+levels\s*:?\*{0,2}$/i.test(trimmed)) {
      insideRawLevels = true;
      if (!order.includes('execution')) {
        order.push('execution');
      }
      activeKey = 'execution';
      continue;
    }

    const headingKey = classifyHeading(trimmed);
    if (headingKey) {
      insideRawLevels = false;
      activeKey = headingKey;
      if (!order.includes(headingKey)) {
        order.push(headingKey);
      }
      continue;
    }

    const cleanedLine = cleanBulletText(trimmed);
    if (!cleanedLine) continue;

    if (activeKey === null) {
      introLines.push(cleanedLine);
    } else if (insideRawLevels) {
      // Keep concise level lines inside Entry / SL / TP block
      buckets.execution.push(cleanedLine);
    } else {
      buckets[activeKey].push(cleanedLine);
    }
  }

  const canonicalOrder: JkAnalysisBlockKey[] = ['structure', 'zones', 'liquidity', 'execution'];
  const blocks: JkAnalysisBlock[] = canonicalOrder
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({
      key,
      title: SECTION_META[key],
      items: buckets[key],
    }));

  // Require at least 2 structured SMC blocks so casual follow-up replies remain normal prose
  if (blocks.length < 2) {
    return null;
  }

  return {
    intro: introLines.length > 0 ? introLines.join(' ') : undefined,
    blocks,
  };
}

