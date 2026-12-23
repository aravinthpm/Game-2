import { X } from 'lucide-react';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

export function TutorialModal({ open, onClose }: TutorialModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Material Planner&apos;s Briefing
            </h2>
            <p className="text-xs text-slate-500">
              Key concepts &amp; scenario assumptions for Lead Time Roulette
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Close briefing"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm text-slate-700 leading-relaxed">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <h3 className="font-semibold text-slate-900">
              1. Inventory Position
            </h3>
            <p className="mt-1">
              Your true replenishment coverage is not just what is in the
              warehouse today:
            </p>
            <code className="block mt-2 px-3 py-2 rounded bg-white border border-slate-200 text-xs font-mono text-slate-800">
              Inventory Position = On-Hand + Open Purchase Orders - Reserved - Backorders
            </code>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <h3 className="font-semibold text-slate-900">
                2. Supplier Lead Time
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Orders do not arrive immediately. Promised lead time is only an
                estimate—actual delivery dates vary by supplier and period.
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <h3 className="font-semibold text-slate-900">
                3. Open Purchase Orders
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Open POs are in transit and count toward Inventory Position, but
                cannot be consumed by production until physically received.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <h3 className="font-semibold text-slate-900">
              4. Reorder Decisions &amp; Uncertainty
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Across 4 rounds (28 days total), you may order in valid multiples
              respecting each SKU&apos;s MOQ, or choose to <strong>Wait</strong>.
              Future demand and exact delivery dates are uncertain—inspect the
              historical charts to judge risk before ordering.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200">
            <h3 className="font-semibold text-amber-900">
              Initial Scenario Assumptions
            </h3>
            <ul className="mt-1.5 text-xs text-amber-900/90 list-disc pl-4 space-y-1">
              <li>All three materials are critical to their associated production activities.</li>
              <li>No substitute material or extra line-side buffer is available.</li>
              <li>If required material is unavailable, the associated production activity is delayed (incurring idle-hour downtime cost).</li>
              <li>Cost parameters are illustrative scenario assumptions, not industry averages.</li>
            </ul>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
