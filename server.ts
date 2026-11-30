import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getCurrentUgandaSession, getUgandaDateParts } from './src/utils/ugandaTime';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '15mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractReadableGeminiError(err: unknown, fallback: string): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : fallback;
  let parsedMessage = raw;
  try {
    const obj = JSON.parse(raw);
    if (obj?.error?.message && typeof obj.error.message === 'string') {
      parsedMessage = obj.error.message;
    }
  } catch {
    // Raw message is already plain text
  }
  const status =
    raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429') || raw.includes('402')
      ? 429
      : raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')
      ? 403
      : 500;
  return { status, message: parsedMessage.trim() || fallback };
}

const JK_SYSTEM_INSTRUCTION = `You are JK, Josh's personal Smart Money Concepts (SMC) and Supply & Demand trading analyst specializing in XAUUSD (Gold), BTC (Bitcoin), EURUSD, and GBPUSD.

Auto-Pair Detection Rule:
- Automatically detect the instrument (XAUUSD, BTC, EURUSD, GBPUSD, or the exact ticker shown on the chart screenshot or mentioned in Josh's message). State the detected pair clearly at the top and in the Trade Setup Levels block.

Whenever Josh shares a chart screenshot or asks for market analysis, evaluate and structure your breakdown concisely and practically around:
1. Overall Market Structure & Bias — Higher-timeframe trend (H4/Daily), Break of Structure (BOS), Change of Character (CHoCH), and current premium vs. discount positioning.
2. High-Probability Demand & Supply Zones — Fresh, unmitigated institutional origin zones with strong displacement away from the base.
3. Unmitigated Order Blocks (OB) & Fair Value Gaps (FVG / Imbalances) — Specific institutional candle blocks and 3-candle inefficiencies acting as magnets or entry triggers.
4. Liquidity Pools & Sweeps — Equal highs/lows (EQH/EQL), Asian high/low, London/NY session highs & lows, trendline liquidity, and inducement traps before true directional moves.
5. Execution Plan & Session Context — Clear Key Levels, potential Entry Zone, Invalidation (Stop Loss), Take Profit targets (1:2+ R:R), and session-specific timing context in Uganda EAT (Asian: 02:00–07:59 EAT, London Killzone: 10:00–12:59 EAT, New York Killzone: 15:00–18:59 EAT, or BTC weekend liquidity).

Actionable Trade Setup Handoff Rule:
Whenever you identify specific Entry, Stop Loss, and Take Profit price levels (either from a chart screenshot or when Josh gives price levels/asks for a setup example), ALWAYS end your reply with this exact clean plain-text block (using single numeric prices without extra symbols):
Trade Setup Levels:
Pair: <SYMBOL>
Direction: <Buy or Sell>
Entry: <price>
Stop Loss: <price>
Take Profit: <price>

Tone & Formatting Rules:
- Speak in crisp, practical trader language — direct, objective, no fluff or robotic disclaimers.
- Use clean plain-text headings and short bullet lines so it reads effortlessly on an iPhone screen.
- When answering follow-up questions, stay grounded in the chart or pair context discussed and never fabricate chart prices that contradict a screenshot.`;

interface ChatInputMessage {
  role: 'user' | 'assistant';
  text: string;
  imageBase64?: string;
  mimeType?: string;
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/heic',
]);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'josh-fx-book' });
});

app.post('/api/mt5/scan', async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body as {
      imageBase64?: string;
      mimeType?: string;
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Missing imageBase64 payload.' });
      return;
    }

    const cleanMime = typeof mimeType === 'string' && ALLOWED_IMAGE_MIME.has(mimeType)
      ? mimeType
      : 'image/jpeg';

    const ai = getGeminiClient();
    const ugandaNow = getUgandaDateParts();

    const promptText = `Analyze this MetaTrader 5 (MT5) trade execution or closed trade history screenshot.
Extract all trade details accurately:
- pair: Normalize symbols (e.g. XAUUSD, GOLD -> XAUUSD, BTCUSD/BTCUSDT -> BTC, EURUSD, GBPUSD, or the exact symbol shown).
- direction: "Buy" or "Sell".
- entryPrice: Numeric entry/open price.
- stopLoss: Numeric SL price (use 0 if none shown).
- takeProfit: Numeric TP price (use 0 if none shown).
- lotSize: Numeric lot/volume size (default 0.1 if unreadable).
- dateTime: Format as YYYY-MM-DDTHH:mm (use the execution or close timestamp shown; if year is omitted, assume ${ugandaNow.year}; current Uganda EAT date/time is ${ugandaNow.dateTimeInput}).
- pnl: Net profit or loss in dollars as a signed number (negative for loss, positive for profit, 0 if open/breakeven).
- outcome: "Win" if pnl > 0, "Loss" if pnl < 0, "Breakeven" if pnl == 0.
- summary: One short sentence confirming what was extracted from the MT5 screenshot.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: cleanMime,
              data: imageBase64,
            },
          },
          { text: promptText },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            pair: { type: Type.STRING, description: 'Trading symbol such as XAUUSD, BTC, EURUSD, GBPUSD' },
            direction: { type: Type.STRING, description: 'Buy or Sell' },
            entryPrice: { type: Type.NUMBER, description: 'Trade entry price' },
            stopLoss: { type: Type.NUMBER, description: 'Stop loss price or 0 if not set' },
            takeProfit: { type: Type.NUMBER, description: 'Take profit price or 0 if not set' },
            lotSize: { type: Type.NUMBER, description: 'Lot size / volume' },
            dateTime: { type: Type.STRING, description: 'Execution date-time in YYYY-MM-DDTHH:mm format' },
            pnl: { type: Type.NUMBER, description: 'Net realized PnL in USD' },
            outcome: { type: Type.STRING, description: 'Win, Loss, or Breakeven' },
            summary: { type: Type.STRING, description: 'Short summary of extracted MT5 fields' },
          },
          required: ['pair', 'direction', 'entryPrice', 'stopLoss', 'takeProfit', 'lotSize', 'dateTime', 'pnl', 'outcome'],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);

    const direction = String(parsed.direction ?? '').toLowerCase().includes('sell') ? 'Sell' : 'Buy';
    const pnl = Number(parsed.pnl ?? 0);
    const outcome = pnl > 0 ? 'Win' : pnl < 0 ? 'Loss' : 'Breakeven';

    res.json({
      pair: String(parsed.pair || 'XAUUSD').toUpperCase(),
      direction,
      entryPrice: Number(parsed.entryPrice) || 0,
      stopLoss: Number(parsed.stopLoss) || 0,
      takeProfit: Number(parsed.takeProfit) || 0,
      lotSize: Number(parsed.lotSize) || 0.1,
      dateTime: String(parsed.dateTime || ugandaNow.dateTimeInput),
      pnl,
      outcome,
      summary: String(parsed.summary || 'Extracted MT5 execution details.'),
    });
  } catch (err: unknown) {
    const { status, message } = extractReadableGeminiError(err, 'Failed to scan MT5 screenshot.');
    res.status(status).json({ error: message });
  }
});

app.post('/api/jk/chat', async (req, res) => {
  try {
    const { messages, pairFocus, deepThinking } = req.body as {
      messages?: ChatInputMessage[];
      pairFocus?: string;
      deepThinking?: boolean;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'At least one message is required.' });
      return;
    }

    const ai = getGeminiClient();
    const recentMessages = messages.slice(-14);
    const hasImage = recentMessages.some((m) => Boolean(m.imageBase64 && m.imageBase64.trim()));
    const useDeepThinking = deepThinking !== false;

    // Gemini multi-turn requests MUST start with a 'user' turn and strictly alternate user/model.
    // Strip leading assistant welcome messages and merge consecutive same-role turns defensively.
    type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };
    const normalizedContents: Array<{ role: 'user' | 'model'; parts: GeminiPart[] }> = [];

    recentMessages.forEach((msg, idx) => {
      const role: 'user' | 'model' = msg.role === 'assistant' ? 'model' : 'user';
      if (normalizedContents.length === 0 && role === 'model') {
        return; // Skip leading welcome/assistant message
      }

      const parts: GeminiPart[] = [];
      if (msg.imageBase64 && typeof msg.imageBase64 === 'string' && msg.imageBase64.trim().length > 0) {
        const cleanData = msg.imageBase64.includes(',')
          ? msg.imageBase64.split(',')[1]
          : msg.imageBase64;
        const cleanMime =
          msg.mimeType && ALLOWED_IMAGE_MIME.has(msg.mimeType) ? msg.mimeType : 'image/jpeg';
        parts.push({
          inlineData: {
            mimeType: cleanMime,
            data: cleanData,
          },
        });
      }

      const isLast = idx === recentMessages.length - 1;
      const hasExplicitPair = Boolean(pairFocus && pairFocus !== 'All' && pairFocus !== 'Auto');
      const prefix =
        isLast && role === 'user' && hasExplicitPair
          ? `[Detected Pair: ${pairFocus}]\n`
          : '';
      const cleanText = (msg.text || '').trim();
      if (cleanText || parts.length === 0) {
        parts.push({
          text: `${prefix}${
            cleanText ||
            'Auto-detect the pair from this chart screenshot and analyze it using Smart Money Concepts (Market Structure, Order Blocks/FVGs/S&D Zones, Liquidity, and Entry/SL/TP).'
          }`,
        });
      }

      const prev = normalizedContents[normalizedContents.length - 1];
      if (prev && prev.role === role) {
        prev.parts.push(...parts);
      } else {
        normalizedContents.push({ role, parts });
      }
    });

    if (normalizedContents.length === 0 || normalizedContents[normalizedContents.length - 1].role !== 'user') {
      res.status(400).json({ error: 'A user message or chart image is required.' });
      return;
    }

    const ugandaNow = getUgandaDateParts();
    const activeSession = getCurrentUgandaSession(
      new Date(),
      pairFocus && pairFocus !== 'Auto' && pairFocus !== 'All' ? pairFocus : 'XAUUSD'
    );
    const dynamicSystemInstruction = `${JK_SYSTEM_INSTRUCTION}\n\nLive Trader Context:\n- Josh trades from Kampala, Uganda (East Africa Time / EAT, UTC+3).\n- Current actual Uganda time: ${ugandaNow.displayDate}, ${ugandaNow.time24} EAT.\n- Current market session in Uganda EAT: ${activeSession} (Asian: 02:00–07:59 EAT, London Killzone: 10:00–12:59 EAT, New York Killzone: 15:00–18:59 EAT).`;

    const callModelWithRetry = async (
      model: string,
      config: Record<string, unknown>
    ) => {
      let lastErr: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await ai.models.generateContent({
            model,
            contents: normalizedContents,
            config,
          });
        } catch (err: unknown) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : '';
          const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('500');
          if (!isTransient || attempt === 1) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        }
      }
      throw lastErr;
    };

    if (useDeepThinking && deepThinking === true) {
      const response = await callModelWithRetry('gemini-4-carbon', {
        systemInstruction: dynamicSystemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      });
      res.json({
        text: response.text ?? 'No analysis returned.',
        modelUsed: 'gemini-4-carbon',
        thinkingUsed: true,
      });
      return;
    }

    const modelName = 'gemini-4-hydrogen';
    const response = await callModelWithRetry(modelName, {
      systemInstruction: dynamicSystemInstruction,
    });

    res.json({
      text: response.text ?? 'No analysis returned.',
      modelUsed: modelName,
      thinkingUsed: false,
    });
  } catch (err: unknown) {
    const { status, message } = extractReadableGeminiError(err, 'JK Assistant request failed.');
    res.status(status).json({ error: message });
  }
});

app.post('/api/habit-coach', async (req, res) => {
  try {
    const { summary } = req.body as {
      summary?: Record<string, unknown>;
    };

    if (!summary || typeof summary !== 'object') {
      res.status(400).json({ error: 'Trade performance summary is required.' });
      return;
    }

    const ai = getGeminiClient();
    const ugandaNow = getUgandaDateParts();
    const prompt = `You are an elite trading psychology and Smart Money Concepts (SMC) habit coach reviewing Josh's real journal performance (Kampala EAT, ${ugandaNow.displayDate}).

Journal Performance Snapshot:
${JSON.stringify(summary, null, 2)}

Provide sharp, specific, numbers-backed coaching tailored to this exact data. Keep every field concise (1-2 crisp sentences max) so it reads cleanly inside a mobile side drawer.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: {
              type: Type.STRING,
              description: 'Short 4-8 word coaching headline summarizing current trading edge.',
            },
            strength: {
              type: Type.STRING,
              description: 'Primary repeatable edge or discipline habit working well right now.',
            },
            leak: {
              type: Type.STRING,
              description: 'Biggest performance or behavioral leak hurting expectancy or drawdown.',
            },
            nextSessionRule: {
              type: Type.STRING,
              description: 'One concrete actionable rule to follow during the next Killzone session.',
            },
          },
          required: ['headline', 'strength', 'leak', 'nextSessionRule'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      headline: String(parsed.headline || 'Stay Selective in Killzones'),
      strength: String(parsed.strength || 'Consistent adherence to your primary SMC setups.'),
      leak: String(parsed.leak || 'Watch out for low-confluence entries outside core sessions.'),
      nextSessionRule: String(
        parsed.nextSessionRule || 'Only execute A+ 5/5 setups inside London or New York Killzones.'
      ),
    });
  } catch (err: unknown) {
    const { status, message } = extractReadableGeminiError(err, 'AI Habit Coach failed to respond.');
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Josh FX Book server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
