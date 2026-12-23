import { Award, RotateCcw, TrendingUp, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CompletedGameReport, SkuId } from '../types';
import { CopyTableButton } from './CopyTableButton';

interface ResultsScreenProps {
  report: CompletedGameReport;
  seedCode: string;
  onPlayAgain: () => void;
  onOpenLeaderboard: () => void;
}

const COST_COLORS = ['#3b82f6', '#64748b', '#ef4444', '#f59e0b'];

export function ResultsScreen({
  report,
  seedCode,
  onPlayAgain,
  onOpenLeaderboard,
}: ResultsScreenProps) {
  const { observation, results, benchmarks } = report;
  const [activeTab, setActiveTab] = useState<
    'overview' | 'rounds' | 'benchmarks'
  >('overview');
  const currency = observation.costModel.currencySymbol;
  const skuIds: SkuId[] = ['SKU_A', 'SKU_B', 'SKU_C'];

  const costBreakdownData = useMemo(
    () => [
      { name: 'Holding Cost', value: results.overallCost.holdingCost },
      { name: 'PO Admin Cost', value: results.overallCost.orderAdminCost },
      { name: 'Downtime Cost', value: results.overallCost.downtimeCost },
      { name: 'Expediting Cost', value: results.overallCost.expeditingCost },
    ],
    [results.overallCost]
  );

  const trajectoryData = useMemo(() => {
    const skuA = observation.skus.SKU_A.inventoryHistory;
    const skuB = observation.skus.SKU_B.inventoryHistory;
    const skuC = observation.skus.SKU_C.inventoryHistory;
    return skuA.map((snap, idx) => ({
      day: `D${snap.day}`,
      SKU_A: snap.endingOnHand - snap.backorders,
      SKU_B: (skuB[idx]?.endingOnHand ?? 0) - (skuB[idx]?.backorders ?? 0),
      SKU_C: (skuC[idx]?.endingOnHand ?? 0) - (skuC[idx]?.backorders ?? 0),
    }));
  }, [observation.skus]);

  // Build visual per-round chart data for each SKU
  const roundChartsBySku = useMemo(() => {
    const map = {} as Record<
      SkuId,
      Array<{
        round: string;
        ordered: number;
        demand: number;
        received: number;
        unmet: number;
        endingOnHand: number;
      }>
    >;

    for (const skuId of skuIds) {
      const sku = observation.skus[skuId];
      const rows = [];
      for (let r = 1; r <= observation.totalRounds; r++) {
        const startDay = (r - 1) * 7 + 1;
        const endDay = r * 7;
        const snaps = sku.inventoryHistory.filter(
          (s) => s.day >= startDay && s.day <= endDay
        );
        const rh = (observation.roundHistory as Array<{
          round: number;
          decisions: Array<{ skuId: SkuId; quantity: number }>;
        }>).find((x) => x.round === r);
        const ordered =
          rh?.decisions.find((d) => d.skuId === skuId)?.quantity ?? 0;

        rows.push({
          round: `R${r} (D${startDay}–${endDay})`,
          ordered,
          demand: snaps.reduce((s, h) => s + h.demandQuantity, 0),
          received: snaps.reduce((s, h) => s + h.receivedQuantity, 0),
          unmet: snaps.reduce((s, h) => s + h.unmetQuantity, 0),
          endingOnHand: snaps[snaps.length - 1]?.endingOnHand ?? 0,
        });
      }
      map[skuId] = rows;
    }
    return map;
  }, [observation, skuIds]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full mb-2">
            <Award className="w-3.5 h-3.5" />
            28-Day Simulation Complete
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Performance Report — {observation.scenarioName}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Seed: <span className="font-mono font-semibold">{seedCode}</span> •{' '}
            {results.score.meetsMinimumServiceLevel
              ? 'Meets 95% minimum service-level benchmark'
              : 'Below 95% minimum service-level benchmark'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right mr-2">
            <div className="text-xs font-medium text-slate-500 uppercase">
              Overall Score
            </div>
            <div className="text-3xl font-bold text-slate-900">
              {results.score.totalScore}
              <span className="text-base font-normal text-slate-400"> / 100</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm font-semibold hover:bg-amber-100 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-600" />
            Leaderboard
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            New Simulation
          </button>
        </div>
      </div>

      {/* Overstocking / Working Capital Trap Warning */}
      {results.score.inventoryEfficiencyScore < 45 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs text-amber-950">
          <strong>Working-Capital Trap Triggered:</strong> Your Inventory
          Efficiency score ({results.score.inventoryEfficiencyScore}/100) was
          below 45 due to holding excessive stock. In real operations, tying up
          capital in bloated buffers prevents a winning score even with 100%
          fill rate.
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'overview', label: 'Summary & Charts' },
          { id: 'rounds', label: 'Round-by-Round Decision Graphs' },
          { id: 'benchmarks', label: 'Policy Benchmarks' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as typeof activeTab)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
              activeTab === t.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Overall Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {[
              {
                label: 'Total Operating Cost',
                value: `${currency}${results.overallCost.totalCost.toLocaleString()}`,
              },
              {
                label: 'Overall Fill Rate',
                value: `${(results.overallFillRate * 100).toFixed(1)}%`,
              },
              {
                label: 'Production Downtime',
                value: `${results.totalDowntimeHours} hrs`,
              },
              {
                label: 'Stockout Days (Sum)',
                value: `${results.totalStockoutDays} days`,
              },
              {
                label: 'Avg Total Inventory',
                value: `${Math.round(results.averageInventory)} units`,
              },
              {
                label: 'Purchase Orders Placed',
                value: `${results.totalOrdersPlaced}`,
              },
            ].map((c) => (
              <div
                key={c.label}
                className="bg-white border border-slate-200 rounded-xl p-4"
              >
                <div className="text-[11px] font-medium text-slate-500">
                  {c.label}
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900">
                  {c.value}
                </div>
              </div>
            ))}
          </div>

          {/* Score Breakdown */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-3">
              Score Breakdown (0–100)
            </h2>
            <div className="grid sm:grid-cols-4 gap-4">
              {[
                {
                  name: 'Production Continuity (40%)',
                  val: results.score.productionContinuityScore,
                },
                {
                  name: 'Inventory Efficiency (25%)',
                  val: results.score.inventoryEfficiencyScore,
                },
                {
                  name: 'Operating Cost (25%)',
                  val: results.score.operatingCostScore,
                },
                {
                  name: 'Planning Discipline (10%)',
                  val: results.score.planningDisciplineScore,
                },
              ].map((s) => (
                <div
                  key={s.name}
                  className="p-3 bg-slate-50 rounded-lg border border-slate-200"
                >
                  <div className="flex justify-between text-xs font-medium text-slate-700">
                    <span>{s.name}</span>
                    <span className="font-bold text-slate-900">{s.val}</span>
                  </div>
                  <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-900"
                      style={{ width: `${s.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* SKU-wise Comparison Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                SKU-wise Performance Comparison
              </h2>
              <CopyTableButton
                headers={['Metric', 'Material A', 'Material B', 'Material C']}
                rows={[
                  ['Total Cost', ...skuIds.map((id) => results.skuMetrics[id].totalCost)],
                  ['Fill Rate %', ...skuIds.map((id) => (results.skuMetrics[id].fillRate * 100).toFixed(1))],
                  ['Stockout Days', ...skuIds.map((id) => results.skuMetrics[id].stockoutDays)],
                  ['Avg Inventory', ...skuIds.map((id) => Math.round(results.skuMetrics[id].averageInventory))],
                  ['Downtime Hrs', ...skuIds.map((id) => results.skuMetrics[id].downtimeHours)],
                  ['Orders Placed', ...skuIds.map((id) => results.skuMetrics[id].ordersPlaced)],
                ]}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Metric</th>
                    {skuIds.map((id) => (
                      <th key={id} className="py-3 px-4 font-semibold">
                        {results.skuMetrics[id].skuName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    {
                      label: 'Total Cost',
                      fn: (id: SkuId) =>
                        `${currency}${results.skuMetrics[id].totalCost.toLocaleString()}`,
                    },
                    {
                      label: 'Fill Rate',
                      fn: (id: SkuId) =>
                        `${(results.skuMetrics[id].fillRate * 100).toFixed(1)}%`,
                    },
                    {
                      label: 'Stockout Days',
                      fn: (id: SkuId) => `${results.skuMetrics[id].stockoutDays} days`,
                    },
                    {
                      label: 'Average Inventory',
                      fn: (id: SkuId) =>
                        `${Math.round(results.skuMetrics[id].averageInventory)} units`,
                    },
                    {
                      label: 'Production Downtime',
                      fn: (id: SkuId) => `${results.skuMetrics[id].downtimeHours} hrs`,
                    },
                    {
                      label: 'Orders Placed',
                      fn: (id: SkuId) => `${results.skuMetrics[id].ordersPlaced}`,
                    },
                  ].map((row) => (
                    <tr key={row.label}>
                      <td className="py-2.5 px-4 font-medium text-slate-700">
                        {row.label}
                      </td>
                      {skuIds.map((id) => (
                        <td
                          key={id}
                          className="py-2.5 px-4 font-semibold text-slate-900"
                        >
                          {row.fn(id)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cost Breakdown & SKU Cost Breakdown Stacked Bar */}
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-1">
                Total Cost Breakdown ({currency})
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                Holding: {currency}{results.overallCost.holdingCost.toLocaleString()} •
                PO Admin: {currency}{results.overallCost.orderAdminCost.toLocaleString()} •
                Downtime: {currency}{results.overallCost.downtimeCost.toLocaleString()} •
                Expediting: {currency}{results.overallCost.expeditingCost.toLocaleString()}
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={costBreakdownData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {costBreakdownData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={COST_COLORS[idx % COST_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v) => `${currency}${Number(v).toLocaleString()}`}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-1">
                Cost Breakdown by SKU ({currency})
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                Holding vs. PO Admin vs. Downtime vs. Expediting per material.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={skuIds.map((id) => ({
                      name: results.skuMetrics[id].skuName,
                      Holding: results.skuMetrics[id].holdingCost,
                      'PO Admin': results.skuMetrics[id].orderAdminCost,
                      Downtime: results.skuMetrics[id].downtimeCost,
                      Expediting: results.skuMetrics[id].expeditingCost,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      formatter={(v) => `${currency}${Number(v).toLocaleString()}`}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Holding" stackId="a" fill="#3b82f6" isAnimationActive={false} />
                    <Bar dataKey="PO Admin" stackId="a" fill="#64748b" isAnimationActive={false} />
                    <Bar dataKey="Downtime" stackId="a" fill="#ef4444" isAnimationActive={false} />
                    <Bar dataKey="Expediting" stackId="a" fill="#f59e0b" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 28-Day Actual Net Inventory Trajectories */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              Actual Net Inventory Trajectories
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Actual ending on-hand minus backorders across all simulated days.
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={trajectoryData}
                  margin={{ top: 5, right: 16, left: 0, bottom: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={{ fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="SKU_A"
                    name="Material A"
                    stroke="#0f172a"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="SKU_B"
                    name="Material B"
                    stroke="#2563eb"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="SKU_C"
                    name="Material C"
                    stroke="#d97706"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'rounds' && (
        <div className="space-y-5">
          {skuIds.map((skuId) => {
            const sku = observation.skus[skuId];
            const data = roundChartsBySku[skuId];
            return (
              <div
                key={skuId}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {sku.name} ({sku.partCode}) — Round-by-Round Flow
                    </h3>
                    <p className="text-xs text-slate-500">
                      Bars: Ordered, Received, Demand, Shortage • Line: Ending
                      On-Hand Inventory
                    </p>
                  </div>
                  <CopyTableButton
                    label={`Copy ${sku.name} Rounds`}
                    headers={[
                      'Round',
                      'Ordered',
                      'Received',
                      'Demand',
                      'Shortage',
                      'Ending On-Hand',
                    ]}
                    rows={data.map((r) => [
                      r.round,
                      r.ordered,
                      r.received,
                      r.demand,
                      r.unmet,
                      r.endingOnHand,
                    ])}
                  />
                </div>

                <div className="grid lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-7 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={data}
                        margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="round"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                        />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                        <Tooltip contentStyle={{ fontSize: '12px' }} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar
                          dataKey="ordered"
                          name="Ordered"
                          fill="#2563eb"
                          radius={[3, 3, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="received"
                          name="Received"
                          fill="#10b981"
                          radius={[3, 3, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="demand"
                          name="Demand"
                          fill="#0f172a"
                          radius={[3, 3, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="unmet"
                          name="Shortage"
                          fill="#ef4444"
                          radius={[3, 3, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="endingOnHand"
                          name="Ending On-Hand"
                          stroke="#f59e0b"
                          strokeWidth={2.5}
                          dot={{ r: 3 }}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="lg:col-span-5 overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-2.5 font-semibold">Round</th>
                          <th className="py-2 px-2.5 font-semibold">Ord</th>
                          <th className="py-2 px-2.5 font-semibold">Rec</th>
                          <th className="py-2 px-2.5 font-semibold">Dem</th>
                          <th className="py-2 px-2.5 font-semibold">Short</th>
                          <th className="py-2 px-2.5 font-semibold">End Inv</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.map((r) => (
                          <tr key={r.round}>
                            <td className="py-2 px-2.5 font-semibold text-slate-900">
                              {r.round}
                            </td>
                            <td className="py-2 px-2.5 text-blue-700 font-semibold">
                              {r.ordered}
                            </td>
                            <td className="py-2 px-2.5 text-emerald-700 font-semibold">
                              {r.received}
                            </td>
                            <td className="py-2 px-2.5 font-semibold">
                              {r.demand}
                            </td>
                            <td
                              className={`py-2 px-2.5 font-semibold ${
                                r.unmet > 0 ? 'text-red-600' : 'text-slate-400'
                              }`}
                            >
                              {r.unmet}
                            </td>
                            <td className="py-2 px-2.5 font-bold text-slate-900">
                              {r.endingOnHand}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'benchmarks' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-slate-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Policy Benchmark Comparison (Seed: {seedCode})
                </h2>
              </div>
              <CopyTableButton
                headers={['Policy', 'Score', 'Total Cost', 'Fill Rate %', 'Downtime Hrs', 'Orders']}
                rows={[
                  [
                    'Your Decisions',
                    results.score.totalScore,
                    results.overallCost.totalCost,
                    (results.overallFillRate * 100).toFixed(1),
                    results.totalDowntimeHours,
                    results.totalOrdersPlaced,
                  ],
                  ...benchmarks.map((b) => [
                    b.policyName,
                    b.score,
                    b.totalCost,
                    (b.fillRate * 100).toFixed(1),
                    b.downtimeHours,
                    b.ordersPlaced,
                  ]),
                ]}
              />
            </div>
            <p className="text-xs text-slate-500 mb-4">
              All benchmark policies ran on the exact same scenario seed and
              initial conditions.
            </p>

            <div className="h-64 w-full mb-6">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    {
                      name: 'Your Run',
                      score: results.score.totalScore,
                    },
                    ...benchmarks.map((b) => ({
                      name: b.policyName,
                      score: b.score,
                    })),
                  ]}
                  margin={{ top: 5, right: 16, left: 10, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    interval={0}
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar
                    dataKey="score"
                    name="Composite Score (0–100)"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Policy</th>
                    <th className="py-2.5 px-3 font-semibold">Score</th>
                    <th className="py-2.5 px-3 font-semibold">Total Cost</th>
                    <th className="py-2.5 px-3 font-semibold">Cost vs You</th>
                    <th className="py-2.5 px-3 font-semibold">Fill Rate</th>
                    <th className="py-2.5 px-3 font-semibold">Downtime</th>
                    <th className="py-2.5 px-3 font-semibold">Orders</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-blue-50/50 font-semibold">
                    <td className="py-2.5 px-3 text-slate-900">Your Decisions</td>
                    <td className="py-2.5 px-3">{results.score.totalScore}</td>
                    <td className="py-2.5 px-3">
                      {currency}
                      {results.overallCost.totalCost.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3">—</td>
                    <td className="py-2.5 px-3">
                      {(results.overallFillRate * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3">{results.totalDowntimeHours} hrs</td>
                    <td className="py-2.5 px-3">{results.totalOrdersPlaced}</td>
                  </tr>
                  {benchmarks.map((b) => (
                    <tr key={b.policyId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {b.policyName}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">{b.score}</td>
                      <td className="py-2.5 px-3">
                        {currency}
                        {b.totalCost.toLocaleString()}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-medium ${
                          b.costDifferenceVsPlayer < 0
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {b.costDifferenceVsPlayer > 0 ? '+' : ''}
                        {currency}
                        {b.costDifferenceVsPlayer.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">
                        {(b.fillRate * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3">{b.downtimeHours} hrs</td>
                      <td className="py-2.5 px-3">{b.ordersPlaced}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
