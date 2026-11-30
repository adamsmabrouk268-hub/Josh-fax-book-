import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { TradeRecord } from '../types/trading';
import { formatCurrencySigned, formatPriceByPair } from '../utils/tradingMath';

interface TradeDetailModalProps {
  trade: TradeRecord | null;
  onClose: () => void;
  onEdit: (trade: TradeRecord) => void;
  onDelete: (tradeId: string) => void;
}

export const TradeDetailModal: React.FC<TradeDetailModalProps> = ({
  trade,
  onClose,
  onEdit,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!trade) return null;

  const isWin = trade.outcome === 'Win' || trade.pnl > 0;
  const isLoss = trade.outcome === 'Loss' || trade.pnl < 0;

  const checklistItems = [
    { key: 'htfAligned', label: 'HTF Market Structure Aligned', done: trade.checklist.htfAligned },
    { key: 'liquiditySwept', label: 'Key Liquidity Pool Swept', done: trade.checklist.liquiditySwept },
    { key: 'zoneMitigated', label: 'Unmitigated OB / FVG / S&D Mitigated', done: trade.checklist.zoneMitigated },
    { key: 'riskManaged', label: 'Fixed Risk & Clear Invalidation Set', done: trade.checklist.riskManaged },
  ];

  const completedChecks = checklistItems.filter((item) => item.done).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-detail-heading"
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111827] border border-slate-800 shadow-2xl overflow-hidden">
        {/* Drag handle on mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <h2 id="trade-detail-heading" className="text-lg font-bold text-white truncate">
              {trade.pair}
            </h2>
            <span
              className={`px-2 py-0.5 rounded text-xs font-semibold tracking-wide ${
                trade.direction === 'Buy'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {trade.direction.toUpperCase()}
            </span>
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
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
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
              <p className="text-xs text-slate-400">Outcome · R:R</p>
              <p className="text-base font-semibold text-white font-mono tabular-nums mt-0.5">
                {trade.outcome} · 1:{trade.riskReward.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Metadata Line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            <span className="text-slate-200 font-medium">{trade.setupTag}</span>
            <span aria-hidden="true">·</span>
            <span>{trade.session}</span>
            <span aria-hidden="true">·</span>
            <span>Emotion: {trade.emotion}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{trade.dateTime.replace('T', ' ')} EAT</span>
          </div>

          {/* Price Matrix */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#090E1A] rounded-xl p-3.5 border border-slate-800/70">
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

          {/* Pre-Trade Discipline Checklist */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-300">
                Pre-Trade Discipline Checklist
              </h3>
              <span className="text-xs font-mono tabular-nums text-emerald-400">
                {completedChecks}/4 verified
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

          {/* Before / After Screenshots */}
          {(trade.beforeScreenshot || trade.afterScreenshot) && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-300">Chart Screenshots</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {trade.beforeScreenshot && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-slate-400">Before Entry</p>
                    <img
                      src={trade.beforeScreenshot}
                      alt={`${trade.pair} before entry chart`}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover rounded-xl border border-slate-800 bg-slate-900"
                    />
                  </div>
                )}
                {trade.afterScreenshot && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-slate-400">After Exit</p>
                    <img
                      src={trade.afterScreenshot}
                      alt={`${trade.pair} after exit chart`}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover rounded-xl border border-slate-800 bg-slate-900"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 pb-safe border-t border-slate-800/80 bg-[#0D1322] flex items-center gap-3">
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
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/25 transition-colors"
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
