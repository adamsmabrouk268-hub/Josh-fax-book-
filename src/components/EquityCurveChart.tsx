import React, { useId, useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TradeRecord } from '../types/trading';
import {
  buildEquityCurveData,
  formatCurrencySigned,
  type EquityCurvePoint,
} from '../utils/tradingMath';

interface EquityCurveChartProps {
  trades: TradeRecord[];
  pairLabel?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: EquityCurvePoint }>;
}

const EquityTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  if (point.index === 0) {
    return (
      <div className="rounded-xl bg-[#090D16] border border-[#1E293B] px-3 py-2 text-xs shadow-xl">
        <p className="font-semibold text-slate-300">Starting Equity</p>
        <p className="font-mono tabular-nums font-bold text-white mt-0.5">$0.00</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-[#090D16] border border-[#1E293B] px-3 py-2.5 text-xs shadow-xl space-y-1">
      <div className="flex items-center justify-between gap-4">
        <span className="font-semibold text-white">
          #{point.index} · {point.pair}
        </span>
        <span className="font-mono tabular-nums text-[11px] text-slate-400">
          {point.dateTime.replace('T', ' ')} EAT
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-slate-400 font-sans">Trade PnL</span>
        <span
          className={
            point.tradePnl > 0
              ? 'text-emerald-400 font-semibold'
              : point.tradePnl < 0
              ? 'text-rose-400 font-semibold'
              : 'text-slate-300'
          }
        >
          {formatCurrencySigned(point.tradePnl)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums border-t border-[#1E293B] pt-1">
        <span className="text-slate-400 font-sans">Cumulative</span>
        <span
          className={
            point.cumulativePnl > 0
              ? 'text-emerald-400 font-bold'
              : point.cumulativePnl < 0
              ? 'text-rose-400 font-bold'
              : 'text-white font-bold'
          }
        >
          {formatCurrencySigned(point.cumulativePnl)}
        </span>
      </div>
    </div>
  );
};

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  trades,
  pairLabel = 'All',
}) => {
  const gradientId = useId().replace(/:/g, '');
  const data = useMemo(() => buildEquityCurveData(trades), [trades]);
  const latestCumulative = data.length > 0 ? data[data.length - 1].cumulativePnl : 0;
  const isNegative = latestCumulative < 0;
  const strokeColor = isNegative ? '#F43F5E' : '#10B981';

  return (
    <section
      aria-label="Cumulative Net PnL growth chart"
      data-testid="equity-curve-section"
      className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4 flex flex-col justify-between space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Equity Curve</h2>
          <p className="text-xs text-slate-400">
            {pairLabel === 'All' ? 'All instruments' : `${pairLabel} only`} · Cumulative Net PnL (EAT)
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono tabular-nums border ${
            latestCumulative > 0
              ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
              : latestCumulative < 0
              ? 'bg-rose-500/12 border-rose-500/25 text-rose-300'
              : 'bg-slate-800/80 border-[#1E293B] text-slate-300'
          }`}
        >
          {formatCurrencySigned(latestCumulative)}
        </span>
      </div>

      {data.length === 0 ? (
        <div className="h-48 sm:h-52 rounded-xl bg-[#090D16] border border-[#1E293B] flex flex-col items-center justify-center px-4 text-center">
          <p className="text-xs font-medium text-slate-300">
            Equity curve plots automatically after your first logged trade
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Tracks cumulative Net PnL ($) in chronological Uganda EAT order
          </p>
        </div>
      ) : (
        <div className="w-full h-48 sm:h-56" data-testid="equity-curve-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 24, left: 0, bottom: 2 }}>
              <defs>
                <linearGradient id={`equityFill-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity={0.28} />
                  <stop offset="85%" stopColor={strokeColor} stopOpacity={0.04} />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={{ stroke: '#1E293B' }}
                padding={{ left: 6, right: 8 }}
              />
              <YAxis
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={false}
                width={56}
                tickFormatter={(val: number) =>
                  val === 0 ? '$0' : `${val > 0 ? '+' : '-'}$${Math.abs(val)}`
                }
              />
              <ReferenceLine y={0} stroke="#334155" strokeDasharray="4 4" />
              <Tooltip content={<EquityTooltip />} />
              <Area
                type="monotone"
                dataKey="cumulativePnl"
                stroke={strokeColor}
                strokeWidth={2.5}
                fill={`url(#equityFill-${gradientId})`}
                dot={{ r: 3.5, fill: strokeColor, strokeWidth: 0 }}
                activeDot={{ r: 5.5, fill: strokeColor, stroke: '#090D16', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
