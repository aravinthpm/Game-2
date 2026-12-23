import { AlertTriangle, ArrowLeft, Gauge, Layers, Lock, ShieldCheck } from 'lucide-react';

interface AlgorithmPageProps {
  onBack: () => void;
}

export function AlgorithmPage({ onBack }: AlgorithmPageProps) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Game
          </button>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Problem &amp; Benchmark Guide
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Supply Chain Challenges, Standard Algorithms &amp; Scoring
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Understand the operational problems you face in the simulation,
              how classical replenishment policies behave, and how your score is
              evaluated.
            </p>
          </div>

          {/* Section 1: What Problems Happen */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2>1. Core Operational Problems in Material Planning</h2>
            </div>

            <div className="grid md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">
                  A. Over-Ordering on Stable Items
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Steady-demand materials with reliable suppliers tempt planners
                  into holding too much buffer. Ordering full lots every round
                  inflates holding costs and ties up working capital without
                  improving service.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">
                  B. Correlated Demand &amp; Supplier Congestion
                </div>
                <p className="text-slate-600 leading-relaxed">
                  During seasonal surges, demand rises sharply at the exact same
                  time supplier lead times stretch out. Averages underestimate
                  both consumption and transit delay simultaneously.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">
                  C. Intermittent Spikes &amp; Dispersion
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Many zero-demand days followed by sudden large spikes, paired
                  with wide lead-time dispersion, make normal-distribution
                  assumptions unreliable—causing either stockouts or bloated
                  safety stock.
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Standard Benchmark Algorithms */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Layers className="w-4 h-4 text-blue-600" />
              <h2>2. Standard Benchmark Algorithms Explained</h2>
            </div>

            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">
                  1. Basic Average-Demand ROP
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Triggers an order when Inventory Position drops below{' '}
                  <code>Average Daily Demand × Promised Lead Time</code>. Because
                  it ignores both demand variance and supplier delays, it
                  frequently stocks out.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">
                  2. Historical Lead-Time ROP
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Replaces promised lead time with the observed historical
                  average lead time. Better than relying on supplier promises,
                  but still lacks a variability safety buffer.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">
                  3. Classical Safety Stock (z = 1.65)
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Uses{' '}
                  <code>ROP = d·L + z·√(L·σ_d² + d²·σ_L²)</code> for a 95%
                  cycle service level. Assumes demand and lead time are
                  independent and stationary—which breaks down under correlated
                  seasonal congestion or intermittent spikes.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">
                  4. Empirical Quantile Policy (Q90)
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Bootstraps historical demand windows over empirical lead times
                  and sets the reorder point at the 90th percentile of
                  demand-during-lead-time (<code>Q_0.90</code>), avoiding
                  normality assumptions.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 md:col-span-2">
                <div className="font-bold text-slate-900">
                  5. Seasonal Demand-Aware Policy
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Scans historical calendar cycles for recurring demand peaks
                  and scales both expected daily consumption and lead-time
                  cover ahead of upcoming surge windows.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-900 text-slate-100 flex items-start gap-3 text-xs">
              <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-white">
                  6. Gagan Labs Reference Policy (Proprietary Benchmark)
                </div>
                <p className="mt-1 text-slate-300 leading-relaxed">
                  Our internal reference model runs on the exact same visible
                  historical data and constraints as every other policy—never
                  seeing future demand or delivery dates—and is kept
                  proprietary as a benchmark target on the results screen.
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Scoring & Anti-Hoarding */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Gauge className="w-4 h-4 text-emerald-600" />
              <h2>3. Composite Score (0–100) &amp; Anti-Hoarding Guardrail</h2>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                <div className="font-bold text-emerald-900">
                  40% Production Continuity
                </div>
                <p className="text-emerald-800/90 mt-1">
                  Combines overall material fill rate (65%) and stockout-free
                  days (35%).
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200">
                <div className="font-bold text-blue-900">
                  25% Inventory Efficiency
                </div>
                <p className="text-blue-800/90 mt-1">
                  Optimal average cover is <strong>5–10 days</strong>. Above 10
                  days, efficiency drops steeply toward 0.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200">
                <div className="font-bold text-amber-900">
                  25% Operating Cost
                </div>
                <p className="text-amber-800/90 mt-1">
                  Sum of Holding (₹2.50/unit/day), PO Admin (₹500/PO), Downtime
                  (₹3,000/hr), and Expediting (₹2,000).
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200">
                <div className="font-bold text-slate-900">
                  10% Planning Discipline
                </div>
                <p className="text-slate-700 mt-1">
                  Penalizes over-frequent ordering, zero-order stockouts, and
                  chronic overstocking (&gt;13 days cover).
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-xs text-red-900">
              <ShieldCheck className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  Why Ordering Full Quantities Every Round Cannot Win
                </div>
                <p className="mt-1 leading-relaxed">
                  In real manufacturing, buying maximum stock every week ties up
                  working capital and warehouse space. If your Inventory
                  Efficiency score falls below <strong>45 / 100</strong> (chronic
                  overstocking), the engine triggers a{' '}
                  <strong>Working-Capital Trap Cap</strong>—limiting your
                  maximum possible total score regardless of 100% fill rate.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
