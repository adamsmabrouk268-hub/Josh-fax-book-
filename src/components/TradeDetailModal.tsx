import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ImagePlus,
  Loader2,
  Maximize2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { TradeRecord } from '../types/trading';
import { compressImageFile } from '../utils/imageUtils';
import {
  formatCurrencySigned,
  formatPriceByPair,
  getTradeSetupGrade,
} from '../utils/tradingMath';
import type { LightboxImage } from './ImageLightbox';

interface TradeDetailModalProps {
  trade: TradeRecord | null;
  onClose: () => void;
  onEdit: (trade: TradeRecord) => void;
  onDelete: (tradeId: string) => void;
  onUpdateScreenshots: (
    trade: TradeRecord,
    updates: { beforeScreenshot?: string; afterScreenshot?: string }
  ) => Promise<void> | void;
  onOpenLightbox: (image: LightboxImage) => void;
}

export const TradeDetailModal: React.FC<TradeDetailModalProps> = ({
  trade,
  onClose,
  onEdit,
  onDelete,
  onUpdateScreenshots,
  onOpenLightbox,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<'mt5' | 'tv' | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const mt5InputRef = useRef<HTMLInputElement | null>(null);
  const tvInputRef = useRef<HTMLInputElement | null>(null);

  if (!trade) return null;

  const isWin = trade.outcome === 'Win' || trade.pnl > 0;
  const isLoss = trade.outcome === 'Loss' || trade.pnl < 0;
  const confluence = getTradeSetupGrade(trade);

  const checklistItems = [
    { key: 'htfAligned', label: 'HTF Bias Aligned', done: Boolean(trade.checklist.htfAligned) },
    { key: 'liquiditySwept', label: 'Liquidity Swept', done: Boolean(trade.checklist.liquiditySwept) },
    { key: 'zoneMitigated', label: 'Unmitigated OB/FVG', done: Boolean(trade.checklist.zoneMitigated) },
    { key: 'killzoneTiming', label: 'Killzone Timing', done: Boolean(trade.checklist.killzoneTiming ?? false) },
    {
      key: 'rrValid',
      label: 'R:R >= 1:2',
      done: Boolean(trade.checklist.rrValid ?? trade.checklist.riskManaged ?? false),
    },
  ];

  const completedChecks = checklistItems.filter((item) => item.done).length;

  const handleUploadSlot = async (file: File, slot: 'mt5' | 'tv') => {
    setUploadError(null);
    setUploadingSlot(slot);
    try {
      const compressed = await compressImageFile(file, 1200, 260000);
      await onUpdateScreenshots(
        trade,
        slot === 'mt5'
          ? { beforeScreenshot: compressed.dataUrl }
          : { afterScreenshot: compressed.dataUrl }
      );
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Unable to attach screenshot.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleRemoveSlot = async (slot: 'mt5' | 'tv') => {
    setUploadError(null);
    setUploadingSlot(slot);
    try {
      await onUpdateScreenshots(
        trade,
        slot === 'mt5' ? { beforeScreenshot: '' } : { afterScreenshot: '' }
      );
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Unable to remove screenshot.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const screenshotSlots = [
    {
      id: 'mt5' as const,
      title: 'MT5 Execution',
      subtitle: 'Order fill or closed trade ticket',
      src: trade.beforeScreenshot,
      inputRef: mt5InputRef,
    },
    {
      id: 'tv' as const,
      title: 'TradingView Markup',
      subtitle: 'SMC structure, OB/FVG & liquidity chart',
      src: trade.afterScreenshot,
      inputRef: tvInputRef,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-detail-heading"
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111827] border border-[#1E293B] shadow-2xl overflow-hidden">
        {/* Drag handle on mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1E293B]">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h2 id="trade-detail-heading" className="text-lg font-bold text-white truncate">
              {trade.pair}
            </h2>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                trade.direction === 'Buy'
                  ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                  : 'bg-rose-500/12 border-rose-500/25 text-rose-300'
              }`}
            >
              {trade.direction.toUpperCase()}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                isWin
                  ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                  : isLoss
                  ? 'bg-rose-500/12 border-rose-500/25 text-rose-300'
                  : 'bg-slate-800/80 border-[#1E293B] text-slate-300'
              }`}
            >
              {trade.outcome}
            </span>
            {trade.isPartialClose && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-500/12 border border-sky-500/25 text-sky-300">
                Partial TP
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trade details"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* PnL & Outcome Hero Strip */}
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
            <div>
              <p className="text-xs text-slate-400">Net Realized PnL</p>
              <p
                className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${
                  isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-200'
                }`}
              >
                {formatCurrencySigned(trade.pnl)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Risk-to-Reward</p>
              <p className="text-base font-semibold text-white font-mono tabular-nums mt-0.5">
                1:{trade.riskReward.toFixed(2)} R:R
              </p>
            </div>
          </div>

          {/* Soft Translucent Status Pills + EAT Timestamp */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-medium">
              {trade.setupTag}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-800/80 border border-[#1E293B] text-slate-200 font-medium">
              {trade.session}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-800/60 border border-[#1E293B] text-slate-300">
              {trade.emotion}
            </span>
            <span className="font-mono tabular-nums text-slate-400 ml-auto">
              {trade.dateTime.replace('T', ' ')} EAT
            </span>
          </div>

          {/* Price Matrix */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#090D16] rounded-xl p-3.5 border border-[#1E293B]">
            <div>
              <p className="text-[11px] text-slate-400">Entry</p>
              <p className="text-sm font-semibold text-white font-mono tabular-nums mt-0.5">
                {formatPriceByPair(trade.entryPrice, trade.pair)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Stop Loss</p>
              <p className="text-sm font-semibold text-rose-400 font-mono tabular-nums mt-0.5">
                {trade.stopLoss > 0 ? formatPriceByPair(trade.stopLoss, trade.pair) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Take Profit</p>
              <p className="text-sm font-semibold text-emerald-400 font-mono tabular-nums mt-0.5">
                {trade.takeProfit > 0 ? formatPriceByPair(trade.takeProfit, trade.pair) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Lot Size</p>
              <p className="text-sm font-semibold text-white font-mono tabular-nums mt-0.5">
                {trade.lotSize.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Partial Close & Runner Breakdown */}
          {trade.isPartialClose && (
            <div
              data-testid="trade-detail-partial-breakdown"
              className="rounded-xl bg-sky-500/8 border border-sky-500/25 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-300">
                  Partial Close &amp; Runner Breakdown
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#090D16] border border-[#1E293B] text-[11px] font-mono tabular-nums text-slate-200">
                  {trade.partialClosePercent ?? 50}% TP1 / {100 - (trade.partialClosePercent ?? 50)}% Runner
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <p className="text-[11px] text-slate-400">TP1 Price</p>
                  <p className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {trade.tp1Price && trade.tp1Price > 0
                      ? formatPriceByPair(trade.tp1Price, trade.pair)
                      : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">TP1 Secured</p>
                  <p
                    className={`font-mono tabular-nums font-semibold mt-0.5 ${
                      (trade.tp1Pnl ?? 0) > 0
                        ? 'text-emerald-400'
                        : (trade.tp1Pnl ?? 0) < 0
                        ? 'text-rose-400'
                        : 'text-slate-200'
                    }`}
                  >
                    {formatCurrencySigned(trade.tp1Pnl ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Runner Status</p>
                  <p className="font-semibold text-sky-200 mt-0.5">
                    {trade.runnerOutcome ?? 'Breakeven'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Runner PnL</p>
                  <p
                    className={`font-mono tabular-nums font-semibold mt-0.5 ${
                      (trade.runnerPnl ?? 0) > 0
                        ? 'text-emerald-400'
                        : (trade.runnerPnl ?? 0) < 0
                        ? 'text-rose-400'
                        : 'text-slate-300'
                    }`}
                  >
                    {formatCurrencySigned(trade.runnerPnl ?? 0)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 5-Point SMC Confluence Checklist */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-300">SMC Confluence Score</h3>
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-mono tabular-nums font-bold border ${
                  confluence.grade === 'A+'
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
                    : confluence.grade === 'B'
                    ? 'bg-amber-500/12 border-amber-500/30 text-amber-300'
                    : 'bg-rose-500/12 border-rose-500/30 text-rose-300'
                }`}
              >
                Grade {confluence.grade} · {completedChecks}/5
              </span>
            </div>
            <div className="space-y-2">
              {checklistItems.map((item) => (
                <div key={item.key} className="flex items-center gap-2.5 text-sm">
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-600 shrink-0" />
                  )}
                  <span className={item.done ? 'text-slate-200' : 'text-slate-500'}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Execution Notes */}
          {trade.notes && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-300">Execution Notes</h3>
              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                {trade.notes}
              </p>
            </div>
          )}

          {/* Dual Screenshot Slots: MT5 Execution & TradingView Markup */}
          <div className="space-y-2.5" data-testid="trade-detail-screenshots">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-300">
                MT5 &amp; TradingView Screenshots
              </h3>
              <span className="text-[11px] text-slate-500">Tap image to zoom full-screen</span>
            </div>

            {uploadError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300"
              >
                {uploadError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {screenshotSlots.map((slot) => {
                const isBusy = uploadingSlot === slot.id;
                return (
                  <div
                    key={slot.id}
                    className="rounded-xl bg-[#090D16] border border-[#1E293B] p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-200">{slot.title}</span>
                      <div className="flex items-center gap-1">
                        {slot.src && (
                          <>
                            <button
                              type="button"
                              onClick={() => slot.inputRef.current?.click()}
                              disabled={isBusy}
                              className="px-2 py-1 rounded-md text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition-colors"
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveSlot(slot.id)}
                              disabled={isBusy}
                              aria-label={`Remove ${slot.title}`}
                              className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-slate-800/80 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <input
                      ref={slot.inputRef}
                      type="file"
                      accept="image/*"
                      aria-label={`Upload ${slot.title}`}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleUploadSlot(file, slot.id);
                        }
                        e.target.value = '';
                      }}
                    />

                    {slot.src ? (
                      <button
                        type="button"
                        data-testid={`open-lightbox-${slot.id}`}
                        onClick={() =>
                          onOpenLightbox({
                            src: slot.src!,
                            title: `${trade.pair} · ${slot.title}`,
                            subtitle: `${trade.direction} · ${trade.setupTag} · ${trade.dateTime.replace('T', ' ')} EAT`,
                          })
                        }
                        aria-label={`Zoom ${slot.title} screenshot`}
                        className="group relative block w-full h-40 rounded-lg overflow-hidden border border-[#1E293B] bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                      >
                        <img
                          src={slot.src}
                          alt={`${trade.pair} ${slot.title}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-150"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#090D16]/85 border border-[#1E293B] px-2 py-1 text-[10px] font-semibold text-slate-200">
                          <Maximize2 className="w-3 h-3 text-emerald-400" />
                          Zoom
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => slot.inputRef.current?.click()}
                        disabled={isBusy}
                        className="w-full h-36 rounded-lg border border-dashed border-[#1E293B] hover:border-emerald-500/50 bg-[#111827]/40 flex flex-col items-center justify-center gap-1.5 px-3 text-center transition-colors disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" />
                        ) : (
                          <ImagePlus className="w-5 h-5 text-emerald-400" />
                        )}
                        <span className="text-xs font-semibold text-slate-200">
                          {isBusy ? 'Saving...' : `Attach ${slot.title}`}
                        </span>
                        <span className="text-[11px] text-slate-500">{slot.subtitle}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 pb-safe border-t border-[#1E293B] bg-[#090D16] flex items-center gap-3">
          {confirmDelete ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onDelete(trade.id);
                  onClose();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-400 transition-colors"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[44px] rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onEdit(trade)}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 transition-colors"
              >
                <Pencil className="w-4 h-4" />
                Edit Trade
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Delete ${trade.pair} trade`}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/12 border border-rose-500/30 px-4 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
