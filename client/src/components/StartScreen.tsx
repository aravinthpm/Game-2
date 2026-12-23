import {
  ArrowRight,
  BookOpen,
  Dices,
  Layers,
  Trophy,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchScenarioPreview } from '../api';
import type { GameObservation, ScenarioSummary, SkuId } from '../types';
import { CopyTableButton } from './CopyTableButton';
import type { AttemptRecord } from './LeaderboardModal';

interface StartScreenProps {
  scenarios: ScenarioSummary[];
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  seedCode: string;
  onSeedCodeChange: (seed: string) => void;
  onRandomizeSeed: () => void;
  selectedScenarioId: string;
  onSelectScenario: (id: string) => void;
  totalRounds: 4 | 8 | 12;
  onTotalRoundsChange: (rounds: 4 | 8 | 12) => void;
  onStart: () => void;
  onOpenTutorial: () => void;
  onOpenLeaderboard: () => void;
  onOpenAlgorithm: () => void;
  attempts: AttemptRecord[];
  loading: boolean;
}

export function StartScreen({
  scenarios,
  playerName,
  onPlayerNameChange,
  seedCode,
  onSeedCodeChange,
  onRandomizeSeed,
  selectedScenarioId,
  onSelectScenario,
  totalRounds,
  onTotalRoundsChange,
  onStart,
  onOpenTutorial,
  onOpenLeaderboard,
  onOpenAlgorithm,
  attempts,
  loading,
}: StartScreenProps) {
  const [preview, setPreview] = useState<GameObservation | null>(null);
  const [activeTab, setActiveTab] = useState<'charts' | 'tables'>('charts');
  const [focusSku, setFocusSku] = useState<'ALL' | SkuId>('ALL');

  useEffect(() => {
    if (!selectedScenarioId) return;
    fetchScenarioPreview(selectedScenarioId, seedCode, totalRounds)
      .then(setPreview)
      .catch(console.error);
  }, [selectedScenarioId, seedCode, totalRounds]);

  const combinedDemandData = useMemo(() => {
    if (!preview) return [];
    const a = preview.skus.SKU_A.demandHistory;
    const b = preview.skus.SKU_B.demandHistory;
    const c = preview.skus.SKU_C.demandHistory;
    // Show last 180 days on front page for crisp readability
    const startIdx = Math.max(0, a.length - 180);
    const rows = [];
    for (let i = startIdx; i < a.length; i++) {
      rows.push({
        day: a[i].day,
        dateLabel: a[i].dateLabel,
        SKU_A: a[i].quantity,
        SKU_B: b[i]?.quantity ?? 0,
        SKU_C: c[i]?.quantity ?? 0,
      });
    }
    return rows;
  }, [preview]);

  const leadTimeData = useMemo(() => {
    if (!preview) return [];
    const target = focusSku === 'ALL' ? 'SKU_B' : focusSku;
    return preview.skus[target].supplierHistory.map((r) => ({
      dateLabel: r.orderDateLabel,
      promised: r.promisedLeadTime,
      actual: r.actualLeadTime,
      poId: r.poId,
    }));
  }, [preview, focusSku]);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Hero Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-900 px-6 py-5 text-white shadow-md">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-200">
              Day 0 Pre-Game Briefing
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight">
              Lead Time Roulette
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300 max-w-2xl">
              Analyze 12 months of historical demand and supplier lead times,
              then manage 3 critical materials across 4 weekly decision rounds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
            >
              <Trophy className="w-4 h-4 text-amber-300" />
              Leaderboard ({attempts.length})
            </button>
            <button
              type="button"
              onClick={onOpenAlgorithm}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              Algorithm &amp; Scoring
            </button>
            <button
              type="button"
              onClick={onOpenTutorial}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              Rules &amp; Setup
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onStart}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-md hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? 'Starting...' : 'Start Round 1'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Controls Bar (Player, Scenario, Horizon, Seed) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs items-end">
          <div className="md:col-span-3">
            <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Users className="w-3.5 h-3.5" />
              Player / Team Name
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => onPlayerNameChange(e.target.value)}
              placeholder="Planner Alpha"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Layers className="w-3.5 h-3.5" />
              Scenario
            </label>
            <select
              value={selectedScenarioId}
              onChange={(e) => onSelectScenario(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.difficulty})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Play Length
            </label>
            <select
              value={totalRounds}
              onChange={(e) =>
                onTotalRoundsChange(Number(e.target.value) as 4 | 8 | 12)
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value={4}>4 Rounds (28d)</option>
              <option value={8}>8 Rounds (56d)</option>
              <option value={12}>12 Rounds (84d)</option>
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Scenario Seed Code (Deterministic)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={seedCode}
                onChange={(e) => onSeedCodeChange(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
              <button
                type="button"
                onClick={onRandomizeSeed}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Dices className="w-4 h-4" />
                Randomize
              </button>
            </div>
          </div>
        </div>

        {/* Game Modes Explained */}
        {scenarios.length > 0 && (
          <div className="grid md:grid-cols-3 gap-3">
            {scenarios.map((sc) => {
              const active = sc.id === selectedScenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScenario(sc.id)}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-white border-slate-900 ring-1 ring-slate-900 shadow-xs'
                      : 'bg-white/70 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {sc.name}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {sc.difficulty}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                    {sc.description}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* How Your Score Works (Explained Upfront) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              How Your Score (0–100) Is Calculated
            </span>
            <span className="text-[11px] text-slate-500">
              Target: Keep production running without holding excessive stock
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200">
              <div className="font-bold text-emerald-900">40% Continuity</div>
              <div className="text-[11px] text-emerald-800/90 mt-0.5">
                Avoid stockouts &amp; production downtime
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200">
              <div className="font-bold text-blue-900">25% Inventory Efficiency</div>
              <div className="text-[11px] text-blue-800/90 mt-0.5">
                Keep healthy cover (6–11d), avoid hoarding
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200">
              <div className="font-bold text-amber-900">25% Operating Cost</div>
              <div className="text-[11px] text-amber-800/90 mt-0.5">
                Minimize holding, PO admin &amp; downtime ₹
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-200">
              <div className="font-bold text-slate-900">10% Discipline</div>
              <div className="text-[11px] text-slate-700 mt-0.5">
                Steady ordering without panic micro-orders
              </div>
            </div>
          </div>
        </div>

        {/* Pre-Game Starting Inventory & Summary */}
        {preview && (
          <>
            <div className="grid md:grid-cols-3 gap-4">
              {Object.values(preview.skus).map((sku) => (
                <div
                  key={sku.skuId}
                  className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {sku.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {sku.partCode} • {sku.supplierName}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      MOQ {sku.moq}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 text-xs pt-3 border-t border-slate-100">
                    <div>
                      <div className="text-[10px] text-slate-500">On-Hand</div>
                      <div className="font-bold text-slate-900">{sku.onHand}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Open PO</div>
                      <div className="font-bold text-slate-900">
                        {sku.openPoQuantity}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Avg Dem/d</div>
                      <div className="font-bold text-slate-900">
                        {sku.demandStats.average}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Avg LT</div>
                      <div className="font-bold text-slate-900">
                        {sku.supplierStats.averageLeadTime}d
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pre-Game Data & Graphs Explorer */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Pre-Game Historical Data &amp; Modeling Explorer
                  </h2>
                  <p className="text-xs text-slate-500">
                    Inspect graphs or copy tables for external modeling before
                    starting Round 1.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                    {(['ALL', 'SKU_A', 'SKU_B', 'SKU_C'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFocusSku(f)}
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                          focusSku === f
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {f === 'ALL' ? 'All SKUs' : f.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveTab('charts')}
                      className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                        activeTab === 'charts'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Graphs
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tables')}
                      className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                        activeTab === 'tables'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Data Tables
                    </button>
                  </div>
                </div>
              </div>

              {activeTab === 'charts' ? (
                <div className="grid lg:grid-cols-2 gap-5">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Historical Daily Demand (Last 6 Months)
                    </h3>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={combinedDemandData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="dateLabel"
                            tick={{ fontSize: 10, fill: '#64748b' }}
                            minTickGap={25}
                          />
                          <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                          <Tooltip contentStyle={{ fontSize: '12px' }} />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          {(focusSku === 'ALL' || focusSku === 'SKU_A') && (
                            <Line
                              type="monotone"
                              dataKey="SKU_A"
                              name="Material A"
                              stroke="#0f172a"
                              dot={false}
                              strokeWidth={1.6}
                              isAnimationActive={false}
                            />
                          )}
                          {(focusSku === 'ALL' || focusSku === 'SKU_B') && (
                            <Line
                              type="monotone"
                              dataKey="SKU_B"
                              name="Material B"
                              stroke="#2563eb"
                              dot={false}
                              strokeWidth={1.6}
                              isAnimationActive={false}
                            />
                          )}
                          {(focusSku === 'ALL' || focusSku === 'SKU_C') && (
                            <Line
                              type="monotone"
                              dataKey="SKU_C"
                              name="Material C"
                              stroke="#d97706"
                              dot={false}
                              strokeWidth={1.6}
                              isAnimationActive={false}
                            />
                          )}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Supplier Lead Time History (
                      {focusSku === 'ALL'
                        ? 'Material B'
                        : preview.skus[focusSku].name}
                      )
                    </h3>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={leadTimeData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="dateLabel"
                            tick={{ fontSize: 10, fill: '#64748b' }}
                            minTickGap={20}
                          />
                          <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                          <Tooltip contentStyle={{ fontSize: '12px' }} />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Line
                            type="monotone"
                            dataKey="promised"
                            name="Promised (days)"
                            stroke="#94a3b8"
                            strokeDasharray="4 4"
                            dot={false}
                            isAnimationActive={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="actual"
                            name="Actual (days)"
                            stroke="#2563eb"
                            strokeWidth={1.8}
                            dot={{ r: 2 }}
                            isAnimationActive={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      365-Day Historical Demand &amp; Supplier Summary
                    </span>
                    <div className="flex gap-2">
                      <CopyTableButton
                        label="Copy 365-Day Demand (TSV)"
                        headers={['Day', 'Date', 'Material A', 'Material B', 'Material C']}
                        rows={preview.skus.SKU_A.demandHistory.map((d, i) => [
                          d.day,
                          d.dateLabel,
                          d.quantity,
                          preview.skus.SKU_B.demandHistory[i]?.quantity ?? 0,
                          preview.skus.SKU_C.demandHistory[i]?.quantity ?? 0,
                        ])}
                      />
                      <CopyTableButton
                        label="Copy PO Lead-Time Log (TSV)"
                        headers={[
                          'SKU',
                          'PO ID',
                          'Order Day',
                          'Promised LT',
                          'Actual LT',
                          'Delay',
                        ]}
                        rows={Object.values(preview.skus).flatMap((s) =>
                          s.supplierHistory.map((r) => [
                            s.name,
                            r.poId,
                            r.orderDay,
                            r.promisedLeadTime,
                            r.actualLeadTime,
                            r.delayDays,
                          ])
                        )}
                      />
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Day</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Material A</th>
                          <th className="py-2 px-3">Material B</th>
                          <th className="py-2 px-3">Material C</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {preview.skus.SKU_A.demandHistory
                          .slice(-60)
                          .reverse()
                          .map((d) => {
                            const bVal =
                              preview.skus.SKU_B.demandHistory.find(
                                (x) => x.day === d.day
                              )?.quantity ?? 0;
                            const cVal =
                              preview.skus.SKU_C.demandHistory.find(
                                (x) => x.day === d.day
                              )?.quantity ?? 0;
                            return (
                              <tr key={d.day}>
                                <td className="py-1.5 px-3 font-mono text-slate-500">
                                  {d.day}
                                </td>
                                <td className="py-1.5 px-3 text-slate-600">
                                  {d.dateLabel}
                                </td>
                                <td className="py-1.5 px-3 font-semibold">
                                  {d.quantity}
                                </td>
                                <td className="py-1.5 px-3 font-semibold">
                                  {bVal}
                                </td>
                                <td className="py-1.5 px-3 font-semibold">
                                  {cVal}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
