import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TradeRecord } from '../types/trading';
import {
  buildSetupTagPerformance,
  formatCurrencySigned,
  type SetupTagPerformance,
} from '../utils/tradingMath';

interface SetupTagChartProps {
  trades: TradeRecord[];
  pairLabel?: string;
}

type MetricMode = 'netPnl' | 'winRate';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SetupTagPerformance }>;
}

const SetupTagTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="rounded-xl bg-[#090D16] border border-[#1E293B] px-3 py-2.5 text-xs shadow-xl space-y-1">
      <div className="flex items-center justify-between gap-4">
        <span className="font-semibold text-white">{item.setupTag}</span>
        <span className="font-mono tabular-nums text-[11px] text-slate-400">
          {item.tradeCount} {item.tradeCount === 1 ? 'trade' : 'trades'}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-slate-400 font-sans">Win Rate</span>
        <span className="font-semibold text-emerald-300">
          {item.winRate.toFixed(1)}% ({item.wins}W · {item.losses}L)
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums border-t border-[#1E293B] pt-1">
        <span className="text-slate-400 font-sans">Net PnL</span>
        <span
          className={
            item.netPnl > 0
              ? 'text-emerald-400 font-bold'
              : item.netPnl < 0
              ? 'text-rose-400 font-bold'
              : 'text-slate-200 font-bold'
          }
        >
          {formatCurrencySigned(item.netPnl)}
        </span>
      </div>
    </div>
  );
};

export const SetupTagChart: React.FC<SetupTagChartProps> = ({
  trades,
  pairLabel = 'All',
}) => {
  const [mode, setMode] = useState<MetricMode>('netPnl');
  const data = useMemo(() => buildSetupTagPerformance(trades), [trades]);

  return (
    <section
      aria-label="Performance by SMC setup tag"
      data-testid="setup-tag-chart-section"
      className="rounded-2xl bg-[#111827] border border-[#1E293B] p-4 flex flex-col justify-between space-y-3"
    >
      <div className="flex items-start sm:items-center justify-between gap-2.5 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold text-white">Performance by Setup Tag</h2>
          <p className="text-xs text-slate-400">
            {pairLabel === 'All' ? 'All instruments' : `${pairLabel} only`} · SMC edge breakdown
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Setup tag chart metric"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#090D16] border border-[#1E293B]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'netPnl'}
            onClick={() => setMode('netPnl')}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
              mode === 'netPnl'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Net PnL ($)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'winRate'}
            onClick={() => setMode('winRate')}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
              mode === 'winRate'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Win Rate (%)
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-48 sm:h-52 rounded-xl bg-[#090D16] border border-[#1E293B] flex flex-col items-center justify-center px-4 text-center">
          <p className="text-xs font-medium text-slate-300">
            Setup tag edge chart unlocks after your first logged trade
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Compare Net PnL ($) and Win Rate (%) across FVG, OB, Demand, Supply &amp; Sweeps
          </p>
        </div>
      ) : (
        <div className="w-full h-48 sm:h-56" data-testid="setup-tag-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 2 }}>
              <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="shortLabel"
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: '#1E293B' }}
              />
              <YAxis
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={false}
                width={52}
                domain={mode === 'winRate' ? [0, 100] : ['auto', 'auto']}
                tickFormatter={(val: number) =>
                  mode === 'winRate'
                    ? `${val}%`
                    : val === 0
                    ? '$0'
                    : `${val > 0 ? '+' : '-'}$${Math.abs(val)}`
                }
              />
              {mode === 'netPnl' && <ReferenceLine y={0} stroke="#334155" strokeDasharray="4 4" />}
              {mode === 'winRate' && <ReferenceLine y={50} stroke="#334155" strokeDasharray="4 4" />}
              <Tooltip
                cursor={{ fill: 'rgba(30, 41, 59, 0.35)' }}
                content={<SetupTagTooltip />}
              />
              <Bar
                dataKey={mode}
                radius={[6, 6, 4, 4]}
                maxBarSize={42}
                isAnimationActive={false}
              >
                {data.map((entry) => {
                  const fill =
                    mode === 'netPnl'
                      ? entry.netPnl >= 0
                        ? '#10B981'
                        : '#F43F5E'
                      : entry.winRate >= 50
                      ? '#10B981'
                      : '#F43F5E';
                  return <Cell key={entry.setupTag} fill={fill} fillOpacity={0.9} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
