import { AlertCircle, Send, Zap } from 'lucide-react';
import type {
  GameObservation,
  PlayerDecisionItem,
  SkuId,
  SkuObservation,
} from '../types';

interface DecisionConsoleProps {
  observation: GameObservation;
  decisions: Record<SkuId, PlayerDecisionItem>;
  onChangeDecision: (skuId: SkuId, next: PlayerDecisionItem) => void;
  onSubmit: () => Promise<void>;
  submitting: boolean;
  error: string | null;
}

function getPresetQuantities(sku: SkuObservation): number[] {
  const step = sku.orderMultiple;
  return [
    sku.moq,
    sku.moq + step * 2,
    sku.moq + step * 4,
    sku.moq + step * 6,
  ];
}

function getDeliveryRiskLabel(sku: SkuObservation): {
  label: string;
  cls: string;
} {
  if (sku.supplierStats.onTimePercent < 70 || sku.supplierStats.stdDevLeadTime > 1.8) {
    return { label: 'Elevated Variability', cls: 'text-amber-700 bg-amber-50' };
  }
  return { label: 'Moderate / Predictable', cls: 'text-emerald-700 bg-emerald-50' };
}

export function DecisionConsole({
  observation,
  decisions,
  onChangeDecision,
  onSubmit,
  submitting,
  error,
}: DecisionConsoleProps) {
  const skuList = Object.values(observation.skus);
  const expeditesSelectedCount = Object.values(decisions).filter(
    (d) => Boolean(d.expeditePoId)
  ).length;

  const validateSingle = (sku: SkuObservation, dec: PlayerDecisionItem): string | null => {
    if (dec.action === 'wait') return null;
    if (!Number.isInteger(dec.quantity) || dec.quantity < sku.moq) {
      return `Minimum order quantity is ${sku.moq}`;
    }
    if (dec.quantity % sku.orderMultiple !== 0) {
      return `Must be a multiple of ${sku.orderMultiple}`;
    }
    return null;
  };

  const hasValidationError = skuList.some(
    (sku) => validateSingle(sku, decisions[sku.skuId]) !== null
  );

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Round {observation.currentRound} Replenishment Decisions (Day{' '}
            {observation.currentDay})
          </h2>
          <p className="text-xs text-slate-500">
            Review all three materials and submit your purchase orders together
            to advance 7 simulated days.
          </p>
        </div>
        {observation.expeditingEnabled && (
          <div className="text-xs font-medium text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg">
            Expedites remaining:{' '}
            <strong>
              {Math.max(0, observation.expeditesRemaining - expeditesSelectedCount)}
            </strong>{' '}
            ({observation.costModel.currencySymbol}
            {observation.costModel.expediteFee.toLocaleString()}/order)
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {skuList.map((sku) => {
          const dec = decisions[sku.skuId];
          const presets = getPresetQuantities(sku);
          const itemError = validateSingle(sku, dec);
          const expectedIpAfter =
            sku.inventoryPosition + (dec.action === 'order' ? dec.quantity : 0);
          const risk = getDeliveryRiskLabel(sku);
          const expOpenPo = sku.openPurchaseOrders.find((p) => !p.expedited);

          return (
            <div
              key={sku.skuId}
              className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {sku.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      MOQ {sku.moq} • Step {sku.orderMultiple}
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${risk.cls}`}
                  >
                    {risk.label}
                  </span>
                </div>

                {/* Action buttons: Wait vs Preset Quantities */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeDecision(sku.skuId, {
                        ...dec,
                        action: 'wait',
                        quantity: 0,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      dec.action === 'wait'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Wait (0)
                  </button>
                  {presets.map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() =>
                        onChangeDecision(sku.skuId, {
                          ...dec,
                          action: 'order',
                          quantity: qty,
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        dec.action === 'order' && dec.quantity === qty
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      +{qty}
                    </button>
                  ))}
                </div>

                {/* Custom Quantity Input */}
                <div className="mb-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Custom Order Quantity
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={sku.orderMultiple}
                    value={dec.quantity}
                    onChange={(e) => {
                      const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                      onChangeDecision(sku.skuId, {
                        ...dec,
                        action: val === 0 ? 'wait' : 'order',
                        quantity: val,
                      });
                    }}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                  {itemError && (
                    <p className="mt-1 text-[11px] text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {itemError}
                    </p>
                  )}
                </div>

                {/* Optional Expedite */}
                {observation.expeditingEnabled && expOpenPo && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-2 mb-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dec.expeditePoId === expOpenPo.poId}
                      disabled={
                        dec.expeditePoId !== expOpenPo.poId &&
                        expeditesSelectedCount >= observation.expeditesRemaining
                      }
                      onChange={(e) =>
                        onChangeDecision(sku.skuId, {
                          ...dec,
                          expeditePoId: e.target.checked ? expOpenPo.poId : null,
                        })
                      }
                    />
                    <Zap className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      Expedite <strong>{expOpenPo.poId}</strong> ({expOpenPo.quantity}{' '}
                      units)
                    </span>
                  </label>
                )}
              </div>

              {/* Pre-submission summary */}
              <div className="pt-3 border-t border-slate-200 text-xs space-y-1 text-slate-600">
                <div className="flex justify-between">
                  <span>Current Inventory Position:</span>
                  <span className="font-semibold text-slate-900">
                    {sku.inventoryPosition}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Proposed Order:</span>
                  <span className="font-semibold text-slate-900">
                    {dec.action === 'order' ? `${dec.quantity} ${sku.unit}` : 'Wait (0)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Expected IP After Order:</span>
                  <span className="font-bold text-blue-700">
                    {expectedIpAfter}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Open POs Incoming:</span>
                  <span className="font-medium text-slate-800">
                    {sku.openPoQuantity} {sku.unit}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-slate-500">
          Order Admin Cost: {observation.costModel.currencySymbol}
          {observation.costModel.orderAdminCost}/PO • Holding Cost:{' '}
          {observation.costModel.currencySymbol}
          {observation.costModel.holdingCostPerUnitPerDay}/unit/day • Downtime:{' '}
          {observation.costModel.currencySymbol}
          {observation.costModel.downtimeCostPerHour.toLocaleString()}/hr
        </div>

        <button
          type="button"
          disabled={hasValidationError || submitting}
          onClick={onSubmit}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          {submitting
            ? 'Simulating...'
            : `Submit Round ${observation.currentRound}`}
        </button>
      </div>
    </section>
  );
}
