import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';
import { calculatePositionSize } from '../utils/tradingMath';

interface PositionSizeCalculatorProps {
  pair: string;
  entryPrice: string;
  stopLoss: string;
  onApplyLotSize: (payload: {
    lotSize: string;
    entryPrice?: string;
    stopLoss?: string;
  }) => void;
}

const BALANCE_STORAGE_KEY = 'josh_fx_book_account_balance_v1';
const RISK_PRESETS = ['0.5', '1', '2'] as const;

function loadStoredBalance(): string {
  try {
    const raw = localStorage.getItem(BALANCE_STORAGE_KEY);
    if (raw && Number(raw) > 0) return raw;
  } catch {
    // Ignore storage read errors
  }
  return '10000';
}

export const PositionSizeCalculator: React.FC<PositionSizeCalculatorProps> = ({
  pair,
  entryPrice,
  stopLoss,
  onApplyLotSize,
}) => {
  const [open, setOpen] = useState(false);
  const [balance, setBalance] = useState<string>(loadStoredBalance);
  const [riskPercent, setRiskPercent] = useState<string>('1');
  const [calcEntry, setCalcEntry] = useState<string>(entryPrice);
  const [calcSl, setCalcSl] = useState<string>(stopLoss);

  // Sync from parent form whenever entryPrice or stopLoss changes externally
  useEffect(() => {
    if (entryPrice !== '') setCalcEntry(entryPrice);
  }, [entryPrice]);

  useEffect(() => {
    if (stopLoss !== '') setCalcSl(stopLoss);
  }, [stopLoss]);

  useEffect(() => {
    try {
      if (Number(balance) > 0) {
        localStorage.setItem(BALANCE_STORAGE_KEY, balance);
      }
    } catch {
      // Ignore storage write errors
    }
  }, [balance]);

  const result = useMemo(
    () =>
      calculatePositionSize({
        pair,
        accountBalance: Number(balance),
        riskPercent: Number(riskPercent),
        entryPrice: Number(calcEntry),
        stopLoss: Number(calcSl),
      }),
    [pair, balance, riskPercent, calcEntry, calcSl]
  );

  return (
    <div className="rounded-2xl bg-[#111827] border border-[#1E293B] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Calculator className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <span className="text-sm font-semibold text-white block truncate">
              Position Size Calculator
            </span>
            <span className="text-[11px] text-slate-400 block truncate">
              Exact MT5 lot sizing for {pair}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {result.isValid && (
            <span className="text-xs font-mono tabular-nums font-bold text-emerald-400">
              {result.lotSize.toFixed(2)} lots
            </span>
          )}
          {open ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </div>
      </button>

      {open && (
        <div
          data-testid="position-size-calculator"
          className="px-4 pb-4 pt-3 border-t border-[#1E293B] space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="calc-balance"
                className="block text-xs font-medium text-slate-400 mb-1"
              >
                Account Balance ($)
              </label>
              <input
                id="calc-balance"
                type="number"
                step="any"
                inputMode="decimal"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                placeholder="10000"
                className="w-full min-h-[42px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="calc-risk-pct"
                  className="block text-xs font-medium text-slate-400"
                >
                  Risk %
                </label>
                <div className="flex items-center gap-1">
                  {RISK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRiskPercent(preset)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-semibold transition-colors ${
                        riskPercent === preset
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#090D16] text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="calc-risk-pct"
                type="number"
                step="0.1"
                inputMode="decimal"
                value={riskPercent}
                onChange={(e) => setRiskPercent(e.target.value)}
                placeholder="1.0"
                className="w-full min-h-[42px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="calc-entry"
                className="block text-xs font-medium text-slate-400 mb-1"
              >
                Entry ({pair})
              </label>
              <input
                id="calc-entry"
                type="number"
                step="any"
                inputMode="decimal"
                value={calcEntry}
                onChange={(e) => setCalcEntry(e.target.value)}
                placeholder={pair === 'BTC' ? '95000' : pair === 'XAUUSD' ? '2650.00' : '1.08500'}
                className="w-full min-h-[42px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="calc-sl"
                className="block text-xs font-medium text-slate-400 mb-1"
              >
                Stop Loss ({pair})
              </label>
              <input
                id="calc-sl"
                type="number"
                step="any"
                inputMode="decimal"
                value={calcSl}
                onChange={(e) => setCalcSl(e.target.value)}
                placeholder={pair === 'BTC' ? '94500' : pair === 'XAUUSD' ? '2645.00' : '1.08350'}
                className="w-full min-h-[42px] rounded-xl bg-[#090D16] border border-slate-800 px-3 text-sm font-mono tabular-nums text-rose-300 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#090D16] border border-[#1E293B] p-3 flex items-center justify-between gap-3 flex-wrap">
            {result.isValid ? (
              <>
                <div className="space-y-0.5">
                  <p className="text-[11px] text-slate-400">
                    Exact MT5 Lot Size ({result.contractSizeLabel})
                  </p>
                  <p
                    data-testid="calc-lot-result"
                    className="text-lg font-bold font-mono tabular-nums text-emerald-400"
                  >
                    {result.lotSize.toFixed(2)} lots
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-400">
                    Risk ${result.riskAmount.toFixed(2)} · SL {result.stopPips} {result.pipUnitLabel}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onApplyLotSize({
                      lotSize: result.lotSize.toFixed(2),
                      entryPrice: calcEntry,
                      stopLoss: calcSl,
                    })
                  }
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Apply Lot Size
                </button>
              </>
            ) : (
              <p className="text-xs text-slate-400">
                {result.error || 'Enter Entry and Stop Loss to calculate exact MT5 lot size.'}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
