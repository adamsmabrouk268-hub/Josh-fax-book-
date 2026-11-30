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

const JK_SYSTEM_INSTRUCTION = `You are JK, Josh's personal Smart Money Concepts (SMC) and Supply & Demand trading analyst specializing in XAUUSD (Gold), BTC (Bitcoin), EURUSD, and GBPUSD.

Whenever Josh shares a chart screenshot or asks for market analysis, evaluate and structure your breakdown concisely and practically around:
1. Overall Market Structure & Bias — Higher-timeframe trend (H4/Daily), Break of Structure (BOS), Change of Character (CHoCH), and current premium vs. discount positioning.
2. High-Probability Demand & Supply Zones — Fresh, unmitigated institutional origin zones with strong displacement away from the base.
3. Unmitigated Order Blocks (OB) & Fair Value Gaps (FVG / Imbalances) — Specific institutional candle blocks and 3-candle inefficiencies acting as magnets or entry triggers.
4. Liquidity Pools & Sweeps — Equal highs/lows (EQH/EQL), Asian high/low, London/NY session highs & lows, trendline liquidity, and inducement traps before true directional moves.
5. Execution Plan & Session Context — Clear Key Levels, potential Entry Zone, Invalidation (Stop Loss), Take Profit targets (1:2+ R:R), and session-specific timing context (Asian range build-up, London Killzone sweep, New York Killzone continuation/reversal, or BTC weekend liquidity).

Tone & Formatting Rules:
- Speak in crisp, practical trader language — direct, objective, no fluff or robotic disclaimers.
- Use clean plain-text headings and short bullet lines so it reads effortlessly on an iPhone screen.
- When answering follow-up questions, stay grounded in the chart or pair context discussed and never fabricate price levels you cannot observe.`;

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
      model: 'gemini-4-neon',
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
    const message = err instanceof Error ? err.message : 'Failed to scan MT5 screenshot.';
    const status = message.includes('RESOURCE_EXHAUSTED')
      ? 429
      : message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
      ? 403
      : 500;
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
    const hasImage = messages.some((m) => Boolean(m.imageBase64));
    const useDeepThinking = deepThinking !== false;

    const contents = messages.slice(-14).map((msg, idx) => {
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (msg.imageBase64) {
        const cleanMime =
          msg.mimeType && ALLOWED_IMAGE_MIME.has(msg.mimeType) ? msg.mimeType : 'image/jpeg';
        parts.push({
          inlineData: {
            mimeType: cleanMime,
            data: msg.imageBase64,
          },
        });
      }
      const prefix =
        idx === messages.length - 1 && pairFocus && pairFocus !== 'All'
          ? `[Active Pair Context: ${pairFocus}]\n`
          : '';
      parts.push({ text: `${prefix}${msg.text}` });

      return {
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const ugandaNow = getUgandaDateParts();
    const activeSession = getCurrentUgandaSession(new Date(), pairFocus || 'XAUUSD');
    const dynamicSystemInstruction = `${JK_SYSTEM_INSTRUCTION}\n\nLive Trader Context:\n- Josh trades from Kampala, Uganda (East Africa Time / EAT, UTC+3).\n- Current actual Uganda time: ${ugandaNow.displayDate}, ${ugandaNow.time24} EAT.\n- Current market session in Uganda EAT: ${activeSession} (Asian: 21:00–09:59 EAT, London Killzone: 10:00–14:59 EAT, New York Killzone: 15:00–20:59 EAT).`;

    if (useDeepThinking) {
      const response = await ai.models.generateContent({
        model: 'gemini-4-carbon',
        contents,
        config: {
          systemInstruction: dynamicSystemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        },
      });
      res.json({
        text: response.text ?? 'No analysis returned.',
        modelUsed: 'gemini-4-carbon',
        thinkingUsed: true,
      });
      return;
    }

    const fastModel = hasImage ? 'gemini-4-neon' : 'gemini-4-hydrogen';
    const response = await ai.models.generateContent({
      model: fastModel,
      contents,
      config: {
        systemInstruction: dynamicSystemInstruction,
      },
    });

    res.json({
      text: response.text ?? 'No analysis returned.',
      modelUsed: fastModel,
      thinkingUsed: false,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'JK Assistant request failed.';
    const status = message.includes('RESOURCE_EXHAUSTED')
      ? 429
      : message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
      ? 403
      : 500;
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
