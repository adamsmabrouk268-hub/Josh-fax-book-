import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  ScanLine,
  Sparkles,
  Split,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DisciplineChecklist,
  JkSetupHandoff,
  Mt5ExtractedTrade,
  RiskGuardSettings,
  RunnerOutcome,
  SmcSetupTag,
  TradeDirection,
  TradeOutcome,
  TradeRecord,
  TraderEmotion,
  TradingSession,
} from '../types/trading';
import { compressImageFile } from '../utils/imageUtils';
import {
  calculateConfluenceScore,
  calculatePartialTradeSummary,
  calculateRiskReward,
  formatCurrencySigned,
  inferTradingSession,
  normalizePairSymbol,
  type DailyLossGuardStatus,
} from '../utils/tradingMath';
import { getUgandaDateTimeInput } from '../utils/ugandaTime';
import { PositionSizeCalculator } from './PositionSizeCalculator';

interface LogTradeTabProps {
  editingTrade: TradeRecord | null;
  prefillSetup: JkSetupHandoff | null;
  dailyLossGuard: DailyLossGuardStatus;
  riskGuardSettings: RiskGuardSettings;
  onClearPrefill: () => void;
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
const PARTIAL_PRESETS = ['50', '70', '80'] as const;
const RUNNER_OUTCOMES: RunnerOutcome[] = ['Breakeven', 'TP2 Hit', 'Stopped Out', 'Running'];


const DEFAULT_CHECKLIST: DisciplineChecklist = {
  htfAligned: true,
  liquiditySwept: true,
  zoneMitigated: true,
  killzoneTiming: true,
  rrValid: true,
};

function normalizeChecklist(input?: DisciplineChecklist): DisciplineChecklist {
  if (!input) return { ...DEFAULT_CHECKLIST };
  return {
    htfAligned: Boolean(input.htfAligned),
    liquiditySwept: Boolean(input.liquiditySwept),
    zoneMitigated: Boolean(input.zoneMitigated),
    killzoneTiming: Boolean(input.killzoneTiming ?? input.riskManaged ?? false),
    rrValid: Boolean(input.rrValid ?? input.riskManaged ?? false),
  };
}

export const LogTradeTab: React.FC<LogTradeTabProps> = ({
  editingTrade,
  prefillSetup,
  dailyLossGuard,
  riskGuardSettings,
  onClearPrefill,
  onCancelEdit,
  onSaveTrade,
}) => {
  const [entryMode, setEntryMode] = useState<'scan' | 'manual'>(
    editingTrade || prefillSetup ? 'manual' : 'scan'
  );
  const [prefillBanner, setPrefillBanner] = useState<boolean>(Boolean(prefillSetup));

  // MT5 Scan State
  const mt5InputRef = useRef<HTMLInputElement | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSummary, setScanSummary] = useState<string | null>(null);
  const [scanReady, setScanReady] = useState(false);

  // Shared Editable Trade Form State
  const [pair, setPair] = useState<string>(editingTrade?.pair ?? prefillSetup?.pair ?? 'XAUUSD');
  const [customPairMode, setCustomPairMode] = useState<boolean>(() => {
    const initialPair = editingTrade?.pair ?? prefillSetup?.pair;
    return initialPair ? !CORE_PAIRS.includes(initialPair as (typeof CORE_PAIRS)[number]) : false;
  });
  const [direction, setDirection] = useState<TradeDirection>(
    editingTrade?.direction ?? prefillSetup?.direction ?? 'Buy'
  );
  const [entryPrice, setEntryPrice] = useState<string>(
    editingTrade
      ? String(editingTrade.entryPrice)
      : prefillSetup
      ? String(prefillSetup.entryPrice)
      : ''
  );
  const [stopLoss, setStopLoss] = useState<string>(
    editingTrade
      ? String(editingTrade.stopLoss)
      : prefillSetup
      ? String(prefillSetup.stopLoss)
      : ''
  );
  const [takeProfit, setTakeProfit] = useState<string>(
    editingTrade
      ? String(editingTrade.takeProfit)
      : prefillSetup
      ? String(prefillSetup.takeProfit)
      : ''
  );
  const [lotSize, setLotSize] = useState<string>(
    editingTrade
      ? String(editingTrade.lotSize)
      : prefillSetup?.lotSize
      ? String(prefillSetup.lotSize)
      : '0.10'
  );
  const [dateTime, setDateTime] = useState<string>(
    () => editingTrade?.dateTime ?? getUgandaDateTimeInput()
  );
  const [outcome, setOutcome] = useState<TradeOutcome>(editingTrade?.outcome ?? 'Win');
  const [pnl, setPnl] = useState<string>(editingTrade ? String(editingTrade.pnl) : '');
  const [isPartialClose, setIsPartialClose] = useState<boolean>(
    Boolean(editingTrade?.isPartialClose)
  );
  const [partialClosePercent, setPartialClosePercent] = useState<string>(
    editingTrade?.partialClosePercent ? String(editingTrade.partialClosePercent) : '50'
  );
  const [tp1Price, setTp1Price] = useState<string>(
    editingTrade?.tp1Price ? String(editingTrade.tp1Price) : ''
  );
  const [tp1Pnl, setTp1Pnl] = useState<string>(
    editingTrade?.tp1Pnl !== undefined ? String(editingTrade.tp1Pnl) : ''
  );
  const [runnerOutcome, setRunnerOutcome] = useState<RunnerOutcome>(
    editingTrade?.runnerOutcome ?? 'Breakeven'
  );
  const [runnerPnl, setRunnerPnl] = useState<string>(
    editingTrade?.runnerPnl !== undefined ? String(editingTrade.runnerPnl) : '0'
  );
  const [session, setSession] = useState<TradingSession>(() =>
    editingTrade?.session ??
    inferTradingSession(
      editingTrade?.dateTime ?? getUgandaDateTimeInput(),
      editingTrade?.pair ?? prefillSetup?.pair ?? 'XAUUSD'
    )
  );
  const [setupTag, setSetupTag] = useState<SmcSetupTag>(
    editingTrade?.setupTag ?? prefillSetup?.setupTag ?? 'FVG'
  );
  const [emotion, setEmotion] = useState<TraderEmotion>(editingTrade?.emotion ?? 'Calm');
  const [checklist, setChecklist] = useState<DisciplineChecklist>(() =>
    normalizeChecklist(editingTrade?.checklist)
  );
  const [beforeScreenshot, setBeforeScreenshot] = useState<string>(
    editingTrade?.beforeScreenshot ?? ''
  );
  const [afterScreenshot, setAfterScreenshot] = useState<string>(
    editingTrade?.afterScreenshot ?? ''
  );
  const [notes, setNotes] = useState<string>(
    editingTrade?.notes ?? prefillSetup?.notes ?? ''
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingTrade) {
      setEntryMode('manual');
      setPrefillBanner(false);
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
      setIsPartialClose(Boolean(editingTrade.isPartialClose));
      setPartialClosePercent(
        editingTrade.partialClosePercent ? String(editingTrade.partialClosePercent) : '50'
      );
      setTp1Price(editingTrade.tp1Price ? String(editingTrade.tp1Price) : '');
      setTp1Pnl(editingTrade.tp1Pnl !== undefined ? String(editingTrade.tp1Pnl) : '');
      setRunnerOutcome(editingTrade.runnerOutcome ?? 'Breakeven');
      setRunnerPnl(editingTrade.runnerPnl !== undefined ? String(editingTrade.runnerPnl) : '0');
      setSession(editingTrade.session);
      setSetupTag(editingTrade.setupTag);
      setEmotion(editingTrade.emotion);
      setChecklist(normalizeChecklist(editingTrade.checklist));
      setBeforeScreenshot(editingTrade.beforeScreenshot ?? '');
      setAfterScreenshot(editingTrade.afterScreenshot ?? '');
      setNotes(editingTrade.notes ?? '');
      setFormError(null);
    }
  }, [editingTrade]);

  useEffect(() => {
    if (prefillSetup) {
      const normalized = normalizePairSymbol(prefillSetup.pair);
      const freshEat = getUgandaDateTimeInput();
      setEntryMode('manual');
      setPair(normalized);
      setCustomPairMode(!CORE_PAIRS.includes(normalized as (typeof CORE_PAIRS)[number]));
      setDirection(prefillSetup.direction);
      setEntryPrice(prefillSetup.entryPrice ? String(prefillSetup.entryPrice) : '');
      setStopLoss(prefillSetup.stopLoss ? String(prefillSetup.stopLoss) : '');
      setTakeProfit(prefillSetup.takeProfit ? String(prefillSetup.takeProfit) : '');
      if (prefillSetup.lotSize && prefillSetup.lotSize > 0) {
        setLotSize(String(prefillSetup.lotSize));
      }
      setDateTime(freshEat);
      setSession(inferTradingSession(freshEat, normalized));
      if (prefillSetup.setupTag) {
        setSetupTag(prefillSetup.setupTag);
      }
      if (prefillSetup.notes) {
        setNotes(prefillSetup.notes);
      }
      setPrefillBanner(true);
      setFormError(null);
      onClearPrefill();
    }
  }, [prefillSetup, onClearPrefill]);

  const rrPreview = useMemo(() => {
    return calculateRiskReward(
      pair,
      direction,
      Number(entryPrice),
      Number(stopLoss),
      Number(takeProfit)
    );
  }, [pair, direction, entryPrice, stopLoss, takeProfit]);

  const partialSummary = useMemo(() => {
    return calculatePartialTradeSummary({
      direction,
      entryPrice: Number(entryPrice),
      stopLoss: Number(stopLoss),
      takeProfit: Number(takeProfit),
      tp1Price: Number(tp1Price),
      partialClosePercent: Number(partialClosePercent),
      tp1Pnl: Number(tp1Pnl || 0),
      runnerOutcome,
      runnerPnl: runnerOutcome === 'Breakeven' ? 0 : Number(runnerPnl || 0),
    });
  }, [
    direction,
    entryPrice,
    stopLoss,
    takeProfit,
    tp1Price,
    partialClosePercent,
    tp1Pnl,
    runnerOutcome,
    runnerPnl,
  ]);

  const confluence = useMemo(() => {
    return calculateConfluenceScore(checklist);
  }, [checklist]);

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
    if (!isPartialClose && !Number.isFinite(pnlNum)) {
      setFormError('Please enter a valid Net PnL amount.');
      return;
    }
    if (isPartialClose) {
      const tp1Val = Number(tp1Pnl === '' ? 0 : tp1Pnl);
      const runnerVal = runnerOutcome === 'Breakeven' ? 0 : Number(runnerPnl === '' ? 0 : runnerPnl);
      if (!Number.isFinite(tp1Val) || !Number.isFinite(runnerVal)) {
        setFormError('Please enter valid dollar PnL amounts for TP1 and Runner.');
        return;
      }
    }
    if (slNum > 0 && tpNum > 0 && rrPreview.warning) {
      setFormError(rrPreview.warning);
      return;
    }

    setSaving(true);
    try {
      const signedPnl = isPartialClose
        ? partialSummary.totalPnl
        : outcome === 'Loss'
        ? -Math.abs(pnlNum)
        : outcome === 'Win'
        ? Math.abs(pnlNum)
        : pnlNum;

      const finalOutcome: TradeOutcome = isPartialClose ? partialSummary.outcome : outcome;
      const finalRR =
        isPartialClose && partialSummary.effectiveRR > 0
          ? partialSummary.effectiveRR
          : rrPreview.isValidGeometry
          ? rrPreview.ratio
          : 0;

      const cleanPartialPct = Math.min(99, Math.max(1, Number(partialClosePercent) || 50));
      const cleanTp1Price = Number(tp1Price);
      const cleanTp1Pnl = Number(tp1Pnl || 0);
      const cleanRunnerPnl = runnerOutcome === 'Breakeven' ? 0 : Number(runnerPnl || 0);

      await onSaveTrade(
        {
          pair: cleanPair,
          direction,
          entryPrice: entryNum,
          stopLoss: slNum,
          takeProfit: tpNum,
          lotSize: lotNum,
          riskReward: finalRR,
          dateTime: dateTime || getUgandaDateTimeInput(),
          outcome: finalOutcome,
          pnl: signedPnl,
          isPartialClose,
          partialClosePercent: isPartialClose ? cleanPartialPct : undefined,
          tp1Price:
            isPartialClose && Number.isFinite(cleanTp1Price) && cleanTp1Price > 0
              ? cleanTp1Price
              : undefined,
          tp1Pnl: isPartialClose ? cleanTp1Pnl : undefined,
          runnerOutcome: isPartialClose ? runnerOutcome : undefined,
          runnerPnl: isPartialClose ? cleanRunnerPnl : undefined,
          session,
          setupTag,
          setupGrade: confluence.grade,
          confluenceScore: confluence.score,
          emotion,
          checklist: {
            htfAligned: checklist.htfAligned,
            liquiditySwept: checklist.liquiditySwept,
            zoneMitigated: checklist.zoneMitigated,
            killzoneTiming: checklist.killzoneTiming,
            rrValid: checklist.rrValid,
          },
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
        setIsPartialClose(false);
        setPartialClosePercent('50');
        setTp1Price('');
        setTp1Pnl('');
        setRunnerOutcome('Breakeven');
        setRunnerPnl('0');
        setDateTime(freshEat);
        setSession(inferTradingSession(freshEat, cleanPair));
        setChecklist({ ...DEFAULT_CHECKLIST });
        setNotes('');
        setBeforeScreenshot('');
        setAfterScreenshot('');
        setScanPreviewUrl('');
        setScanReady(false);
        setScanSummary(null);
        setPrefillBanner(false);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to save trade.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Prominent Coral Daily Drawdown & Loss Guard Cooldown Banner */}
      {dailyLossGuard.isTriggered && (
        <div
          role="alert"
          data-testid="daily-loss-guard-banner"
          className="rounded-2xl bg-rose-500/15 border border-rose-500/50 p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1 min-w-0">
            <p className="text-sm font-bold text-rose-200">
              Session Cooldown Advised — Daily Loss Guard Hit
            </p>
            <p className="text-xs text-rose-200/90 leading-relaxed">
              {dailyLossGuard.reasons.join(' · ')}. Today&apos;s EAT tally:{' '}
              <span className="font-mono tabular-nums font-semibold">
                {formatCurrencySigned(dailyLossGuard.todayNetPnl)}
              </span>{' '}
              ({dailyLossGuard.todayLossCount}{' '}
              {dailyLossGuard.todayLossCount === 1 ? 'loss' : 'losses'} vs limit{' '}
              {riskGuardSettings.maxDailyLoss > 0 ? `$${riskGuardSettings.maxDailyLoss}` : 'off'} /{' '}
              {riskGuardSettings.maxLossesPerDay > 0 ? `${riskGuardSettings.maxLossesPerDay}L` : 'off'}).
              Step away from the charts and protect your capital.
            </p>
          </div>
        </div>
      )}

      {/* JK-to-Journal Prefill Banner */}
      {prefillBanner && (
        <div
          data-testid="jk-handoff-banner"
          className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <p className="text-xs font-medium text-emerald-200">
              Entry, Stop Loss, and Take Profit pre-filled from JK Assistant analysis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPrefillBanner(false)}
            aria-label="Dismiss JK prefill banner"
            className="p-1 text-emerald-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Collapsible Quick MT5 Position Size Calculator */}
      <PositionSizeCalculator
        pair={pair}
        entryPrice={entryPrice}
        stopLoss={stopLoss}
        onApplyLotSize={({ lotSize: nextLot, entryPrice: nextEntry, stopLoss: nextSl }) => {
          setLotSize(nextLot);
          if (nextEntry) setEntryPrice(nextEntry);
          if (nextSl) setStopLoss(nextSl);
          if (entryMode !== 'manual' && !scanReady) {
            setEntryMode('manual');
          }
        }}
      />

      {/* Top Mode Toggle */}
      {!editingTrade ? (
        <div
          role="tablist"
          aria-label="Trade entry method"
          className="grid grid-cols-[1.35fr_1fr] gap-1.5 p-1.5 rounded-2xl bg-[#111827] border border-[#1E293B]"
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
        <section className="rounded-2xl bg-[#111827] border border-[#1E293B] p-5 space-y-4">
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
            className="w-full min-h-[120px] rounded-2xl border border-dashed border-slate-700 hover:border-emerald-500/60 bg-[#090D16] p-5 flex flex-col items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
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
          className="rounded-2xl bg-[#111827] border border-[#1E293B] p-5 space-y-5"
        >
          {entryMode === 'scan' && scanReady && (
            <div className="pb-3 border-b border-[#1E293B] flex items-center justify-between">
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
                        : 'bg-[#090D16] text-slate-300 border border-slate-800 hover:border-slate-700'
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
                    : 'bg-[#090D16] text-slate-300 border border-slate-800 hover:border-slate-700'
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
                className="mt-2 w-full min-h-[44px] rounded-xl bg-[#090D16] border border-slate-800 px-3.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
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
                          : 'bg-[#090D16] text-slate-300 border border-slate-800'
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
                          : 'bg-[#090D16] text-slate-300 border border-slate-800'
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
                className="w-full min-h-[44px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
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
                className="w-full min-h-[44px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-rose-300 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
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
                className="w-full min-h-[44px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-emerald-300 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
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
                className="w-full min-h-[44px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Live Auto-Calculated R:R Readout */}
          <div className="rounded-xl bg-[#090D16] border border-[#1E293B] px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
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

          {/* Partial Close / Runner Toggle & Panel */}
          <div
            data-testid="partial-close-section"
            className="rounded-xl bg-[#090D16] border border-[#1E293B] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Split className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Partial Close / Runner</p>
                  <p className="text-[11px] text-slate-400">
                    Log TP1 partial profit + Break-Even or TP2 runner accurately
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isPartialClose}
                data-testid="partial-close-toggle"
                onClick={() => setIsPartialClose((prev) => !prev)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  isPartialClose
                    ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                    : 'bg-[#111827] border-[#1E293B] text-slate-400 hover:text-white'
                }`}
              >
                {isPartialClose ? 'Enabled' : 'Off'}
              </button>
            </div>

            {isPartialClose && (
              <div
                data-testid="partial-close-panel"
                className="pt-3 border-t border-[#1E293B] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <label
                        htmlFor="partial-percent"
                        className="text-[11px] font-medium text-slate-400"
                      >
                        TP1 Close %
                      </label>
                      <div className="flex items-center gap-1">
                        {PARTIAL_PRESETS.map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setPartialClosePercent(pct)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                              partialClosePercent === pct
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-[#111827] text-slate-400 border border-[#1E293B]'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      id="partial-percent"
                      type="number"
                      min="1"
                      max="99"
                      step="1"
                      inputMode="numeric"
                      value={partialClosePercent}
                      onChange={(e) => setPartialClosePercent(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl bg-[#111827] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="tp1-price"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      TP1 Price (Optional)
                    </label>
                    <input
                      id="tp1-price"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={tp1Price}
                      onChange={(e) => setTp1Price(e.target.value)}
                      placeholder="2660.00"
                      className="w-full min-h-[40px] rounded-xl bg-[#111827] border border-slate-800 px-3 text-sm font-mono tabular-nums text-emerald-300 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="tp1-pnl"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      TP1 Secured PnL ($)
                    </label>
                    <input
                      id="tp1-pnl"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      required={isPartialClose}
                      value={tp1Pnl}
                      onChange={(e) => setTp1Pnl(e.target.value)}
                      placeholder="250.00"
                      className="w-full min-h-[40px] rounded-xl bg-[#111827] border border-slate-800 px-3 text-sm font-mono tabular-nums text-emerald-300 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1.6fr_1fr] gap-2.5 items-end">
                  <div className="space-y-1">
                    <span className="block text-[11px] font-medium text-slate-400">
                      Runner Outcome ({100 - Math.min(99, Math.max(1, Number(partialClosePercent) || 50))}% remaining)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {RUNNER_OUTCOMES.map((opt) => {
                        const active = runnerOutcome === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setRunnerOutcome(opt);
                              if (opt === 'Breakeven') setRunnerPnl('0');
                            }}
                            className={`min-h-[38px] px-2 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? opt === 'TP2 Hit'
                                  ? 'bg-emerald-500 text-slate-950'
                                  : opt === 'Stopped Out'
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-sky-500 text-slate-950'
                                : 'bg-[#111827] text-slate-300 border border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="runner-pnl"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      Runner PnL ($)
                    </label>
                    <input
                      id="runner-pnl"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      disabled={runnerOutcome === 'Breakeven'}
                      value={runnerOutcome === 'Breakeven' ? '0' : runnerPnl}
                      onChange={(e) => setRunnerPnl(e.target.value)}
                      placeholder="0.00"
                      className="w-full min-h-[38px] rounded-xl bg-[#111827] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white disabled:opacity-50 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Live Partial Close Summary Strip */}
                <div
                  data-testid="partial-close-summary"
                  className="rounded-lg bg-sky-500/10 border border-sky-500/25 px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-xs"
                >
                  <span className="font-semibold text-sky-200">{partialSummary.label}</span>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span
                      className={`font-bold ${
                        partialSummary.totalPnl > 0
                          ? 'text-emerald-400'
                          : partialSummary.totalPnl < 0
                          ? 'text-rose-400'
                          : 'text-slate-200'
                      }`}
                    >
                      Total {formatCurrencySigned(partialSummary.totalPnl)}
                    </span>
                    <span className="text-slate-300">
                      {partialSummary.outcome}
                      {partialSummary.effectiveRR > 0
                        ? ` · 1:${partialSummary.effectiveRR.toFixed(2)} Eff. R:R`
                        : ''}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* PnL & Date/Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="net-pnl" className="block text-xs font-medium text-slate-400 mb-1.5">
                {isPartialClose ? 'Total Net PnL ($) · Auto-Summed' : 'Net PnL ($)'}
              </label>
              <input
                id="net-pnl"
                type="number"
                step="any"
                inputMode="decimal"
                required={!isPartialClose}
                readOnly={isPartialClose}
                value={isPartialClose ? String(partialSummary.totalPnl) : pnl}
                onChange={(e) => {
                  if (!isPartialClose) setPnl(e.target.value);
                }}
                placeholder={outcome === 'Loss' ? '-150.00' : '450.00'}
                className={`w-full min-h-[44px] rounded-xl bg-[#090D16] border px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500 ${
                  isPartialClose ? 'border-sky-500/40 text-sky-200' : 'border-slate-800'
                }`}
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
                className="w-full min-h-[44px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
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
                        : 'bg-[#090D16] text-slate-300 border border-slate-800 hover:border-slate-700'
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
                          : 'bg-[#090D16] text-slate-300 border border-slate-800 hover:border-slate-700'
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
                          : 'bg-[#090D16] text-slate-300 border border-slate-800'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 5-Point SMC Confluence Score & Setup Grade */}
          <div className="space-y-2.5" data-testid="smc-confluence-section">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="block text-xs font-semibold text-slate-300">
                SMC Confluence Checklist
              </span>
              <span
                data-testid="live-setup-grade"
                className={`px-2.5 py-0.5 rounded-lg text-xs font-mono tabular-nums font-bold ${
                  confluence.grade === 'A+'
                    ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                    : confluence.grade === 'B'
                    ? 'bg-amber-500/15 border border-amber-500/40 text-amber-300'
                    : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
                }`}
              >
                Grade {confluence.grade} · {confluence.score}/5
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { key: 'htfAligned' as const, label: 'HTF Bias Aligned' },
                { key: 'liquiditySwept' as const, label: 'Liquidity Swept' },
                { key: 'zoneMitigated' as const, label: 'Unmitigated OB/FVG' },
                { key: 'killzoneTiming' as const, label: 'Killzone Timing' },
                { key: 'rrValid' as const, label: 'R:R >= 1:2' },
              ].map((item) => {
                const checked = Boolean(checklist[item.key]);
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
                        : 'bg-[#090D16] border-slate-800 text-slate-400'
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

          {/* MT5 Execution & TradingView Markup Screenshots */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { label: 'MT5 Execution Screenshot', slot: 'before' as const, src: beforeScreenshot },
              { label: 'TradingView Chart Markup', slot: 'after' as const, src: afterScreenshot },
            ].map((item) => (
              <div key={item.slot} className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-400">{item.label}</span>
                {item.src ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#090D16]">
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
                  <label className="min-h-[84px] rounded-xl border border-dashed border-slate-800 hover:border-slate-600 bg-[#090D16] flex flex-col items-center justify-center gap-1.5 cursor-pointer text-xs text-slate-400 hover:text-slate-200 transition-colors">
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
              className="w-full rounded-xl bg-[#090D16] border border-slate-800 p-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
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
