import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SkuObservation } from '../types';

interface DemandAnalysisPanelProps {
  sku: SkuObservation;
}

type WindowOption = '90' | '180' | '365';

export function DemandAnalysisPanel({ sku }: DemandAnalysisPanelProps) {
  const [windowDays, setWindowDays] = useState<WindowOption>('365');
  const [showMovingAvg, setShowMovingAvg] = useState(true);
  const [showBaseline, setShowBaseline] = useState(true);

  const chartData = useMemo(() => {
    const all = sku.demandHistory;
    const n = Number(windowDays);
    const sliced = all.slice(-n);

    // Compute 14-day moving average using full history context
    return sliced.map((rec) => {
      const idx = all.findIndex((r) => r.day === rec.day);
      const start = Math.max(0, idx - 13);
      const slice = all.slice(start, idx + 1);
      const ma14 =
        slice.reduce((s, r) => s + r.quantity, 0) / Math.max(1, slice.length);
      return {
        day: rec.day,
        dateLabel: rec.dateLabel,
        demand: rec.quantity,
        ma14: Math.round(ma14 * 10) / 10,
        isCurrentWindow: rec.day >= 1,
      };
    });
  }, [sku.demandHistory, windowDays]);

  const stats = sku.demandStats;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Historical &amp; Observed Daily Demand — {sku.name}
            </h3>
            <p className="text-xs text-slate-500">
              Daily consumption ({sku.unit}/day). Inspect cycles, spikes, and
              zero-demand periods.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showMovingAvg}
                onChange={(e) => setShowMovingAvg(e.target.checked)}
                className="rounded border-slate-300"
              />
              14-Day Moving Avg
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showBaseline}
                onChange={(e) => setShowBaseline(e.target.checked)}
                className="rounded border-slate-300"
              />
              Historical Avg ({stats.average})
            </label>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(['90', '180', '365'] as WindowOption[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setWindowDays(opt)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                    windowDays === opt
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt === '365' ? '12M' : opt === '180' ? '6M' : '3M'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 16, left: 0, bottom: 18 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="dateLabel"
                tick={{ fontSize: 11, fill: '#64748b' }}
                minTickGap={28}
                label={{
                  value: 'Calendar Date (Day 0 = Simulation Start)',
                  position: 'insideBottom',
                  offset: -10,
                  fontSize: 11,
                  fill: '#64748b',
                }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                label={{
                  value: `Demand (${sku.unit}/day)`,
                  angle: -90,
                  position: 'insideLeft',
                  offset: 10,
                  fontSize: 11,
                  fill: '#64748b',
                }}
              />
              <Tooltip
                contentStyle={{
                  fontSize: '12px',
                  borderRadius: '8px',
                  borderColor: '#cbd5e1',
                }}
                formatter={(value, name) => [
                  `${value} ${sku.unit}`,
                  name === 'demand' ? 'Daily Demand' : '14-Day Moving Avg',
                ]}
                labelFormatter={(label, payload) => {
                  const day = payload?.[0]?.payload?.day;
                  return `${label} (Day ${day})`;
                }}
              />
              <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: '12px' }} />
              {showBaseline && (
                <ReferenceLine
                  y={stats.average}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  label={{
                    value: `Avg ${stats.average}`,
                    position: 'right',
                    fontSize: 10,
                    fill: '#64748b',
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey="demand"
                name="Daily Demand"
                stroke="#3b82f6"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
              {showMovingAvg && (
                <Line
                  type="monotone"
                  dataKey="ma14"
                  name="14-Day Moving Avg"
                  stroke="#0f172a"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Demand Statistics Panel */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Average Demand', value: `${stats.average} /day` },
          { label: 'Median Demand', value: `${stats.median} /day` },
          { label: 'Std. Deviation', value: `${stats.stdDev}` },
          { label: 'Minimum', value: `${stats.min} ${sku.unit}` },
          { label: 'Maximum', value: `${stats.max} ${sku.unit}` },
          { label: 'Zero-Demand Days', value: `${stats.zeroPercent}%` },
          { label: '14-Day Moving Avg', value: `${stats.recentMovingAvg} /day` },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-white border border-slate-200 rounded-lg p-3.5"
          >
            <div className="text-[11px] font-medium text-slate-500">
              {item.label}
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900">
              {item.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
