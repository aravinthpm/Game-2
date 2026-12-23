import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SkuObservation } from '../types';

interface LeadTimeAnalysisPanelProps {
  sku: SkuObservation;
}

export function LeadTimeAnalysisPanel({ sku }: LeadTimeAnalysisPanelProps) {
  const records = sku.supplierHistory;
  const stats = sku.supplierStats;

  const histogramData = useMemo(() => {
    const counts = new Map<number, number>();
    for (const r of records) {
      counts.set(r.actualLeadTime, (counts.get(r.actualLeadTime) ?? 0) + 1);
    }
    const min = stats.minLeadTime;
    const max = stats.maxLeadTime;
    const bins = [];
    for (let lt = min; lt <= max; lt++) {
      bins.push({
        leadTime: `${lt}d`,
        days: lt,
        count: counts.get(lt) ?? 0,
      });
    }
    return bins;
  }, [records, stats.minLeadTime, stats.maxLeadTime]);

  return (
    <div className="space-y-5">
      {/* Supplier Statistics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Avg Lead Time', value: `${stats.averageLeadTime} d` },
          { label: 'Median LT', value: `${stats.medianLeadTime} d` },
          { label: 'LT Std. Dev', value: `${stats.stdDevLeadTime} d` },
          { label: 'Min LT', value: `${stats.minLeadTime} d` },
          { label: 'Max LT', value: `${stats.maxLeadTime} d` },
          { label: '90th Pct LT', value: `${stats.p90LeadTime} d` },
          { label: 'On-Time %', value: `${stats.onTimePercent}%` },
          { label: 'Avg Delay (Late)', value: `${stats.avgDelayWhenLate} d` },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-white border border-slate-200 rounded-lg p-3"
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

      {/* 4 Lead-Time Visualisations */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* 1. Historical Lead-Time Line + 3. Promised vs Actual */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Historical Lead Time: Promised vs. Actual ({sku.supplierName})
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Tracks actual days from PO placement to receipt against supplier
            promised lead time.
          </p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={records}
                margin={{ top: 5, right: 16, left: 0, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="orderDateLabel"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  minTickGap={24}
                  label={{
                    value: 'Order Date',
                    position: 'insideBottom',
                    offset: -10,
                    fontSize: 11,
                    fill: '#64748b',
                  }}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  label={{
                    value: 'Lead Time (days)',
                    angle: -90,
                    position: 'insideLeft',
                    offset: 10,
                    fontSize: 11,
                    fill: '#64748b',
                  }}
                />
                <Tooltip
                  contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                  formatter={(v, name) => [
                    `${v} days`,
                    name === 'actualLeadTime' ? 'Actual LT' : 'Promised LT',
                  ]}
                />
                <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="promisedLeadTime"
                  name="Promised LT"
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="actualLeadTime"
                  name="Actual LT"
                  stroke="#0f172a"
                  strokeWidth={1.8}
                  dot={{ r: 2.5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Lead-Time Distribution Histogram */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Lead-Time Distribution Histogram
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Frequency of observed delivery lead times across {records.length}{' '}
            historical purchase orders.
          </p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={histogramData}
                margin={{ top: 5, right: 16, left: 0, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="leadTime"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  label={{
                    value: 'Actual Lead Time (days)',
                    position: 'insideBottom',
                    offset: -10,
                    fontSize: 11,
                    fill: '#64748b',
                  }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  label={{
                    value: 'PO Count',
                    angle: -90,
                    position: 'insideLeft',
                    offset: 10,
                    fontSize: 11,
                    fill: '#64748b',
                  }}
                />
                <Tooltip
                  contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                  formatter={(v) => [`${v} POs`, 'Frequency']}
                />
                <Bar
                  dataKey="count"
                  name="PO Count"
                  fill="#3b82f6"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Historical PO Delivery Records Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Historical Purchase Order Delivery Log (Most Recent First)
          </h3>
          <span className="text-xs text-slate-500">
            {records.length} completed deliveries
          </span>
        </div>
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">PO ID</th>
                <th className="py-2.5 px-4 font-semibold">Order Date</th>
                <th className="py-2.5 px-4 font-semibold">Promised</th>
                <th className="py-2.5 px-4 font-semibold">Actual Receipt</th>
                <th className="py-2.5 px-4 font-semibold">Actual LT</th>
                <th className="py-2.5 px-4 font-semibold">Delay</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...records].reverse().map((r) => (
                <tr key={r.poId} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-mono text-slate-800">{r.poId}</td>
                  <td className="py-2 px-4 text-slate-600">{r.orderDateLabel}</td>
                  <td className="py-2 px-4 text-slate-600">{r.promisedDateLabel}</td>
                  <td className="py-2 px-4 text-slate-600">{r.actualReceiptDateLabel}</td>
                  <td className="py-2 px-4 font-semibold text-slate-900">
                    {r.actualLeadTime} d
                  </td>
                  <td className="py-2 px-4 text-slate-600">
                    {r.delayDays > 0 ? `+${r.delayDays} d` : '0 d'}
                  </td>
                  <td className="py-2 px-4">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        r.onTime
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {r.onTime ? 'On Time' : 'Late'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
