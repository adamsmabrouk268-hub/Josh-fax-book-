import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DisciplineChecklist,
  Mt5ExtractedTrade,
  SmcSetupTag,
  TradeDirection,
  TradeOutcome,
  TradeRecord,
  TraderEmotion,
  TradingSession,
} from '../types/trading';
import { compressImageFile } from '../utils/imageUtils';
import {
  calculateRiskReward,
  inferTradingSession,
  normalizePairSymbol,
} from '../utils/tradingMath';
import { getUgandaDateTimeInput } from '../utils/ugandaTime';

interface LogTradeTabProps {
  editingTrade: TradeRecord | null;
  onCancelEdit: () => void;
  onSaveTrade: (trade: Omit<TradeRecord, 'id'>, existingId?: string) => Promise<void> | void;
}

const CORE_PAIRS = ['XAUUSD', 'BTC', 'EURUSD', 'GBPUSD'] as const;
const SESSIONS: TradingSession[] = [
  'Asian',
  'London Killzone',
  'New York Killzone',
  'Weekend/Crypto',
];
const SETUP_TAGS: SmcSetupTag[] = [
  'Demand Zone',
  'Supply Zone',
  'FVG',
  'Order Block',
  'Liquidity Sweep',
  'BOS Retest',
];
const EMOTIONS: TraderEmotion[] = ['Calm', 'Confident', 'FOMO', 'Revenge'];
const OUTCOMES: TradeOutcome[] = ['Win', 'Loss', 'Breakeven'];


export const LogTradeTab: React.FC<LogTradeTabProps> = ({
  editingTrade,
  onCancelEdit,
  onSaveTrade,
}) => {
  const [entryMode, setEntryMode] = useState<'scan' | 'manual'>(
    editingTrade ? 'manual' : 'scan'
  );

  // MT5 Scan State
  const mt5InputRef = useRef<HTMLInputElement | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSummary, setScanSummary] = useState<string | null>(null);
  const [scanReady, setScanReady] = useState(false);

  // Shared Editable Trade Form State
  const [pair, setPair] = useState<string>(editingTrade?.pair ?? 'XAUUSD');
  const [customPairMode, setCustomPairMode] = useState<boolean>(
    editingTrade ? !CORE_PAIRS.includes(editingTrade.pair as (typeof CORE_PAIRS)[number]) : false
  );
  const [direction, setDirection] = useState<TradeDirection>(editingTrade?.direction ?? 'Buy');
  const [entryPrice, setEntryPrice] = useState<string>(
    editingTrade ? String(editingTrade.entryPrice) : ''
  );
  const [stopLoss, setStopLoss] = useState<string>(
    editingTrade ? String(editingTrade.stopLoss) : ''
  );
  const [takeProfit, setTakeProfit] = useState<string>(
    editingTrade ? String(editingTrade.takeProfit) : ''
  );
  const [lotSize, setLotSize] = useState<string>(
    editingTrade ? String(editingTrade.lotSize) : '0.10'
  );
  const [dateTime, setDateTime] = useState<string>(
    () => editingTrade?.dateTime ?? getUgandaDateTimeInput()
  );
  const [outcome, setOutcome] = useState<TradeOutcome>(editingTrade?.outcome ?? 'Win');
  const [pnl, setPnl] = useState<string>(editingTrade ? String(editingTrade.pnl) : '');
  const [session, setSession] = useState<TradingSession>(() =>
    editingTrade?.session ??
    inferTradingSession(editingTrade?.dateTime ?? getUgandaDateTimeInput(), editingTrade?.pair ?? 'XAUUSD')
  );
  const [setupTag, setSetupTag] = useState<SmcSetupTag>(editingTrade?.setupTag ?? 'FVG');
  const [emotion, setEmotion] = useState<TraderEmotion>(editingTrade?.emotion ?? 'Calm');
  const [checklist, setChecklist] = useState<DisciplineChecklist>(
    editingTrade?.checklist ?? {
      htfAligned: true,
      liquiditySwept: true,
      zoneMitigated: true,
      riskManaged: true,
    }
  );
  const [beforeScreenshot, setBeforeScreenshot] = useState<string>(
    editingTrade?.beforeScreenshot ?? ''
  );
  const [afterScreenshot, setAfterScreenshot] = useState<string>(
    editingTrade?.afterScreenshot ?? ''
  );
  const [notes, setNotes] = useState<string>(editingTrade?.notes ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingTrade) {
      setEntryMode('manual');
      setPair(editingTrade.pair);
      setCustomPairMode(
        !CORE_PAIRS.includes(editingTrade.pair as (typeof CORE_PAIRS)[number])
      );
      setDirection(editingTrade.direction);
      setEntryPrice(String(editingTrade.entryPrice));
      setStopLoss(String(editingTrade.stopLoss));
      setTakeProfit(String(editingTrade.takeProfit));
      setLotSize(String(editingTrade.lotSize));
      setDateTime(editingTrade.dateTime);
      setOutcome(editingTrade.outcome);
      setPnl(String(editingTrade.pnl));
      setSession(editingTrade.session);
      setSetupTag(editingTrade.setupTag);
      setEmotion(editingTrade.emotion);
      setChecklist(editingTrade.checklist);
      setBeforeScreenshot(editingTrade.beforeScreenshot ?? '');
      setAfterScreenshot(editingTrade.afterScreenshot ?? '');
      setNotes(editingTrade.notes ?? '');
      setFormError(null);
    }
  }, [editingTrade]);

  const rrPreview = useMemo(() => {
    return calculateRiskReward(
      pair,
      direction,
      Number(entryPrice),
      Number(stopLoss),
      Number(takeProfit)
    );
  }, [pair, direction, entryPrice, stopLoss, takeProfit]);

  const handleMt5Upload = async (file: File) => {
    setScanning(true);
    setScanError(null);
    setScanSummary(null);
    try {
      const compressed = await compressImageFile(file, 1400, 320000);
      setScanPreviewUrl(compressed.dataUrl);
      setBeforeScreenshot(compressed.dataUrl);

      const response = await fetch('/api/mt5/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Could not scan MT5 screenshot.');
      }

      const extracted = payload as Mt5ExtractedTrade;
      const normalizedPair = normalizePairSymbol(extracted.pair || 'XAUUSD');
      setPair(normalizedPair);
      setCustomPairMode(!CORE_PAIRS.includes(normalizedPair as (typeof CORE_PAIRS)[number]));
      setDirection(extracted.direction === 'Sell' ? 'Sell' : 'Buy');
      setEntryPrice(extracted.entryPrice ? String(extracted.entryPrice) : '');
      setStopLoss(extracted.stopLoss ? String(extracted.stopLoss) : '');
      setTakeProfit(extracted.takeProfit ? String(extracted.takeProfit) : '');
      setLotSize(extracted.lotSize ? String(extracted.lotSize) : '0.10');
      const dt = extracted.dateTime || getUgandaDateTimeInput();
      setDateTime(dt);
      setPnl(String(extracted.pnl ?? 0));
      setOutcome(extracted.outcome ?? 'Win');
      setSession(inferTradingSession(dt, normalizedPair));
      setScanSummary(extracted.summary || 'MT5 execution details extracted.');
      setScanReady(true);
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : 'MT5 scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleScreenshotUpload = async (
    file: File,
    slot: 'before' | 'after'
  ) => {
    try {
      const compressed = await compressImageFile(file, 1200, 260000);
      if (slot === 'before') {
        setBeforeScreenshot(compressed.dataUrl);
      } else {
        setAfterScreenshot(compressed.dataUrl);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to process screenshot.');
    }
  };

  const handleOutcomeChange = (nextOutcome: TradeOutcome) => {
    setOutcome(nextOutcome);
    const numeric = Number(pnl);
    if (Number.isFinite(numeric) && numeric !== 0) {
      if (nextOutcome === 'Loss' && numeric > 0) {
        setPnl(String(-Math.abs(numeric)));
      } else if (nextOutcome === 'Win' && numeric < 0) {
        setPnl(String(Math.abs(numeric)));
      }
    } else if (nextOutcome === 'Breakeven') {
      setPnl('0');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanPair = normalizePairSymbol(pair);
    const entryNum = Number(entryPrice);
    const slNum = Number(stopLoss || 0);
    const tpNum = Number(takeProfit || 0);
    const lotNum = Number(lotSize);
    const pnlNum = Number(pnl === '' ? 0 : pnl);

    if (!cleanPair || cleanPair.length < 2) {
      setFormError('Please select or enter a valid trading pair.');
      return;
    }
    if (!Number.isFinite(entryNum) || entryNum <= 0) {
      setFormError('Entry Price must be greater than 0.');
      return;
    }
    if (!Number.isFinite(lotNum) || lotNum <= 0) {
      setFormError('Lot Size must be greater than 0.');
      return;
    }
    if (!Number.isFinite(pnlNum)) {
      setFormError('Please enter a valid Net PnL amount.');
      return;
    }
    if (slNum > 0 && tpNum > 0 && rrPreview.warning) {
      setFormError(rrPreview.warning);
      return;
    }

    setSaving(true);
    try {
      const signedPnl =
        outcome === 'Loss'
          ? -Math.abs(pnlNum)
          : outcome === 'Win'
          ? Math.abs(pnlNum)
          : pnlNum;

      await onSaveTrade(
        {
          pair: cleanPair,
          direction,
          entryPrice: entryNum,
          stopLoss: slNum,
          takeProfit: tpNum,
          lotSize: lotNum,
          riskReward: rrPreview.isValidGeometry ? rrPreview.ratio : 0,
          dateTime: dateTime || getUgandaDateTimeInput(),
          outcome,
          pnl: signedPnl,
          session,
          setupTag,
          emotion,
          checklist,
          beforeScreenshot: beforeScreenshot || undefined,
          afterScreenshot: afterScreenshot || undefined,
          notes: notes.trim() || undefined,
        },
        editingTrade?.id
      );

      // Reset form after saving new trade
      if (!editingTrade) {
        const freshEat = getUgandaDateTimeInput();
        setEntryPrice('');
        setStopLoss('');
        setTakeProfit('');
        setPnl('');
        setDateTime(freshEat);
        setSession(inferTradingSession(freshEat, cleanPair));
        setNotes('');
        setBeforeScreenshot('');
        setAfterScreenshot('');
        setScanPreviewUrl('');
        setScanReady(false);
        setScanSummary(null);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to save trade.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Top Mode Toggle */}
      {!editingTrade ? (
        <div
          role="tablist"
          aria-label="Trade entry method"
          className="grid grid-cols-[1.35fr_1fr] gap-1.5 p-1.5 rounded-2xl bg-[#111827] border border-slate-800/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={entryMode === 'scan'}
            onClick={() => setEntryMode('scan')}
            className={`min-h-[44px] px-2.5 flex items-center justify-center gap-1.5 rounded-xl text-[12px] sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              entryMode === 'scan'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5 shrink-0" />
            <span>Scan MT5 Screenshot</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={entryMode === 'manual'}
            onClick={() => setEntryMode('manual')}
            className={`min-h-[44px] px-2.5 flex items-center justify-center rounded-xl text-[12px] sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              entryMode === 'manual'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span>Manual Entry</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#111827] border border-slate-700 px-4 py-3">
          <div>
            <p className="text-xs text-emerald-400 font-semibold">Editing Trade</p>
            <p className="text-sm font-semibold text-white">
              {editingTrade.pair} · {editingTrade.direction} · {editingTrade.dateTime.replace('T', ' ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelEdit}
            className="min-h-[40px] px-3.5 rounded-lg bg-slate-800 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            Cancel
          </button>
        </div>
      )}

      {/* MT5 Screenshot Auto-Scan Dropzone */}
      {entryMode === 'scan' && !editingTrade && (
        <section className="rounded-2xl bg-[#111827] border border-slate-800/80 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                MetaTrader 5 Vision Auto-Scan
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Upload an MT5 execution or closed trade history screenshot to auto-fill pair, prices, lot size, time, and PnL.
              </p>
            </div>
          </div>

          <input
            ref={mt5InputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleMt5Upload(file);
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => mt5InputRef.current?.click()}
            disabled={scanning}
            className="w-full min-h-[120px] rounded-2xl border border-dashed border-slate-700 hover:border-emerald-500/60 bg-[#090E1A] p-5 flex flex-col items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
          >
            {scanning ? (
              <>
                <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" />
                <span className="text-sm font-semibold text-white">
                  Extracting MT5 execution details...
                </span>
              </>
            ) : (
              <>
                <Camera className="w-7 h-7 text-emerald-400" />
                <span className="text-sm font-semibold text-white">
                  {scanPreviewUrl ? 'Scan Another MT5 Screenshot' : 'Tap to Upload MT5 Screenshot'}
                </span>
                <span className="text-xs text-slate-400">
                  PNG, JPG, or iPhone HEIC screenshot
                </span>
              </>
            )}
          </button>

          {scanError && (
            <div role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">
              {scanError}
            </div>
          )}

          {scanPreviewUrl && (
            <div className="flex items-center gap-3 pt-1">
              <img
                src={scanPreviewUrl}
                alt="Uploaded MT5 screenshot preview"
                referrerPolicy="no-referrer"
                className="w-20 h-20 object-cover rounded-xl border border-slate-800 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-400">
                  {scanReady ? 'Extracted & Ready to Confirm' : 'Screenshot Attached'}
                </p>
                {scanSummary && (
                  <p className="text-xs text-slate-300 mt-1">{scanSummary}</p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Confirmation Card (after scan) OR Full Manual Form */}
      {(entryMode === 'manual' || scanReady || editingTrade) && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#111827] border border-slate-800/80 p-5 space-y-5"
        >
          {entryMode === 'scan' && scanReady && (
            <div className="pb-3 border-b border-slate-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Verify Extracted Trade &amp; Tag Setup
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Adjust any field if needed, tap your SMC setup tag, and save.
                </p>
              </div>
            </div>
          )}

          {/* Pair Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300">
              Instrument Pair
            </label>
            <div className="flex flex-wrap gap-2">
              {CORE_PAIRS.map((p) => {
                const active = !customPairMode && pair === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setCustomPairMode(false);
                      setPair(p);
                    }}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#090E1A] text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setCustomPairMode(true)}
                className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                  customPairMode
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#090E1A] text-slate-300 border border-slate-800 hover:border-slate-700'
                }`}
              >
                Custom
              </button>
            </div>
            {customPairMode && (
              <input
                type="text"
                value={pair}
                onChange={(e) => setPair(e.target.value.toUpperCase())}
                placeholder="e.g. NAS100, USDJPY"
                aria-label="Custom pair symbol"
                className="mt-2 w-full min-h-[44px] rounded-xl bg-[#090E1A] border border-slate-800 px-3.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            )}
          </div>

          {/* Direction & Outcome */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-300">Direction</span>
              <div className="grid grid-cols-2 gap-2">
                {(['Buy', 'Sell'] as const).map((dir) => {
                  const active = direction === dir;
                  return (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setDirection(dir)}
                      className={`min-h-[44px] rounded-xl text-sm font-semibold transition-colors ${
                        active
                          ? dir === 'Buy'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-rose-500 text-white'
                          : 'bg-[#090E1A] text-slate-300 border border-slate-800'
                      }`}
                    >
                      {dir}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-300">Outcome</span>
              <div className="grid grid-cols-3 gap-2">
                {OUTCOMES.map((item) => {
                  const active = outcome === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handleOutcomeChange(item)}
                      className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                        active
                          ? item === 'Win'
                            ? 'bg-emerald-500 text-slate-950'
                            : item === 'Loss'
                            ? 'bg-rose-500 text-white'
                            : 'bg-slate-200 text-slate-950'
                          : 'bg-[#090E1A] text-slate-300 border border-slate-800'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Price Inputs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="entry-price" className="block text-xs font-medium text-slate-400 mb-1.5">
                Entry Price
              </label>
              <input
                id="entry-price"
                type="number"
                step="any"
                inputMode="decimal"
                required
                value={entryPrice}
                onChange={(e) => setEntryPrice(e.target.value)}
                placeholder="2650.50"
                className="w-full min-h-[44px] rounded-xl bg-[#090E1A] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="stop-loss" className="block text-xs font-medium text-slate-400 mb-1.5">
                Stop Loss
              </label>
              <input
                id="stop-loss"
                type="number"
                step="any"
                inputMode="decimal"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                placeholder="2645.50"
                className="w-full min-h-[44px] rounded-xl bg-[#090E1A] border border-slate-800 px-3 text-sm font-mono tabular-nums text-rose-300 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="take-profit" className="block text-xs font-medium text-slate-400 mb-1.5">
                Take Profit
              </label>
              <input
                id="take-profit"
                type="number"
                step="any"
                inputMode="decimal"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                placeholder="2665.50"
                className="w-full min-h-[44px] rounded-xl bg-[#090E1A] border border-slate-800 px-3 text-sm font-mono tabular-nums text-emerald-300 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="lot-size" className="block text-xs font-medium text-slate-400 mb-1.5">
                Lot Size
              </label>
              <input
                id="lot-size"
                type="number"
                step="any"
                inputMode="decimal"
                required
                value={lotSize}
                onChange={(e) => setLotSize(e.target.value)}
                placeholder="0.50"
                className="w-full min-h-[44px] rounded-xl bg-[#090E1A] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Live Auto-Calculated R:R Readout */}
          <div className="rounded-xl bg-[#090E1A] border border-slate-800/80 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="text-[11px] text-slate-400">Calculated Risk-to-Reward</p>
              <p
                data-testid="calculated-rr"
                className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                  rrPreview.warning
                    ? 'text-rose-400'
                    : rrPreview.isValidGeometry
                    ? 'text-emerald-400'
                    : 'text-slate-300'
                }`}
              >
                {rrPreview.formatted}
              </p>
            </div>
            {rrPreview.isValidGeometry ? (
              <div className="text-right font-mono tabular-nums text-xs text-slate-400">
                <span>Risk {rrPreview.riskPips} {rrPreview.pipUnitLabel}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>Target {rrPreview.rewardPips} {rrPreview.pipUnitLabel}</span>
              </div>
            ) : rrPreview.warning ? (
              <p className="text-xs text-rose-400">{rrPreview.warning}</p>
            ) : null}
          </div>

          {/* PnL & Date/Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="net-pnl" className="block text-xs font-medium text-slate-400 mb-1.5">
                Net PnL ($)
              </label>
              <input
                id="net-pnl"
                type="number"
                step="any"
                inputMode="decimal"
                required
                value={pnl}
                onChange={(e) => setPnl(e.target.value)}
                placeholder={outcome === 'Loss' ? '-150.00' : '450.00'}
                className="w-full min-h-[44px] rounded-xl bg-[#090E1A] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="trade-datetime" className="block text-xs font-medium text-slate-400">
                  Date &amp; Time (Uganda EAT)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const nowEat = getUgandaDateTimeInput();
                    setDateTime(nowEat);
                    setSession(inferTradingSession(nowEat, pair));
                  }}
                  className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300"
                >
                  Now (EAT)
                </button>
              </div>
              <input
                id="trade-datetime"
                type="datetime-local"
                required
                value={dateTime}
                onChange={(e) => {
                  const val = e.target.value;
                  setDateTime(val);
                  if (!editingTrade && val) {
                    setSession(inferTradingSession(val, pair));
                  }
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#090E1A] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* SMC Setup Tag */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300">SMC Setup Tag</span>
            <div className="flex flex-wrap gap-2">
              {SETUP_TAGS.map((tag) => {
                const active = setupTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSetupTag(tag)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#090E1A] text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Session & Emotion */}
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-300">Session</span>
              <div className="flex flex-wrap gap-2">
                {SESSIONS.map((item) => {
                  const active = session === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setSession(item)}
                      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-slate-100 text-slate-950'
                          : 'bg-[#090E1A] text-slate-300 border border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-300">Emotion</span>
              <div className="grid grid-cols-4 gap-2">
                {EMOTIONS.map((item) => {
                  const active = emotion === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setEmotion(item)}
                      className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold transition-colors ${
                        active
                          ? item === 'FOMO' || item === 'Revenge'
                            ? 'bg-rose-500/20 border border-rose-500/50 text-rose-300'
                            : 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                          : 'bg-[#090E1A] text-slate-300 border border-slate-800'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4-Point Pre-Trade Discipline Checklist */}
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-slate-300">
              Pre-Trade Discipline Checklist
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { key: 'htfAligned' as const, label: 'HTF Market Structure Aligned' },
                { key: 'liquiditySwept' as const, label: 'Key Liquidity Pool Swept' },
                { key: 'zoneMitigated' as const, label: 'Unmitigated OB / FVG / S&D' },
                { key: 'riskManaged' as const, label: 'Fixed Risk & Invalidation Set' },
              ].map((item) => {
                const checked = checklist[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() =>
                      setChecklist((prev) => ({
                        ...prev,
                        [item.key]: !prev[item.key],
                      }))
                    }
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left flex items-center gap-2.5 text-xs font-medium transition-colors ${
                      checked
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#090E1A] border-slate-800 text-slate-400'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                        checked ? 'bg-emerald-500 text-slate-950' : 'border border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Before & After Chart Screenshots */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { label: 'Before Chart Screenshot', slot: 'before' as const, src: beforeScreenshot },
              { label: 'After Chart Screenshot', slot: 'after' as const, src: afterScreenshot },
            ].map((item) => (
              <div key={item.slot} className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-400">{item.label}</span>
                {item.src ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#090E1A]">
                    <img
                      src={item.src}
                      alt={item.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-32 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        item.slot === 'before'
                          ? setBeforeScreenshot('')
                          : setAfterScreenshot('')
                      }
                      aria-label={`Remove ${item.label}`}
                      className="absolute top-2 right-2 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg bg-slate-950/80 text-slate-200 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="min-h-[84px] rounded-xl border border-dashed border-slate-800 hover:border-slate-600 bg-[#090E1A] flex flex-col items-center justify-center gap-1.5 cursor-pointer text-xs text-slate-400 hover:text-slate-200 transition-colors">
                    <ImagePlus className="w-5 h-5 text-slate-400" />
                    <span>Attach Screenshot</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleScreenshotUpload(file, item.slot);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            ))}
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="trade-notes" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Trade Notes &amp; Lessons
            </label>
            <textarea
              id="trade-notes"
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Asian sweep into London FVG, waited for M5 CHoCH confirmation..."
              className="w-full rounded-xl bg-[#090E1A] border border-slate-800 p-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {formError && (
            <div role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300 flex items-center justify-between gap-2">
              <span>{formError}</span>
              <button
                type="button"
                onClick={() => setFormError(null)}
                aria-label="Dismiss error"
                className="p-1 text-rose-300 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 active:scale-[0.99] transition-all disabled:opacity-60"
          >
            {saving
              ? 'Saving Trade...'
              : editingTrade
              ? 'Update Trade'
              : 'Save Trade to Journal'}
          </button>
        </form>
      )}
    </div>
  );
};
