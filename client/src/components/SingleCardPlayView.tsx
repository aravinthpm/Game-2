import {
  AlertCircle,
  CalendarClock,
  Clock,
  Info,
  PackageCheck,
  Send,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  GameObservation,
  PlayerDecisionItem,
  PurchaseOrder,
  SkuId,
  SkuObservation,
  SkuStatus,
} from '../types';

interface SingleCardPlayViewProps {
  observation: GameObservation;
  decisions: Record<SkuId, PlayerDecisionItem>;
  onChangeDecision: (skuId: SkuId, next: PlayerDecisionItem) => void;
  onSubmit: () => Promise<void>;
  onInspectSku: (skuId: SkuId) => void;
  submitting: boolean;
  error: string | null;
}

function statusBadgeClass(status: SkuStatus): string {
  switch (status) {
    case 'Healthy':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Watch':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'At risk':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'Stockout':
      return 'bg-red-50 text-red-700 border-red-200';
  }
}

function buildMiniProjection(
  sku: SkuObservation,
  currentDay: number,
  totalDays: number,
  proposedQty: number
) {
  const avgDaily = sku.demandStats.average;
  const avgLt = Math.round(sku.supplierStats.averageLeadTime);
  const incomingByDay = new Map<number, number>();

  for (const po of sku.openPurchaseOrders) {
    const arr = Math.max(currentDay + 1, po.promisedDay);
    incomingByDay.set(arr, (incomingByDay.get(arr) ?? 0) + po.quantity);
  }
  if (proposedQty > 0) {
    const est = currentDay + avgLt;
    if (est <= totalDays) {
      incomingByDay.set(est, (incomingByDay.get(est) ?? 0) + proposedQty);
    }
  }

  const pts: Array<{ day: string; dayNum: number; inv: number }> = [];
  let level = sku.onHand - sku.backorders;
  pts.push({ day: `D${currentDay}`, dayNum: currentDay, inv: Math.round(level) });
  const end = Math.min(totalDays, currentDay + 14);
  let firstStockoutDay: number | null = null;
  for (let d = currentDay + 1; d <= end; d++) {
    level = level + (incomingByDay.get(d) ?? 0) - avgDaily;
    const rounded = Math.round(level);
    if (rounded <= 0 && firstStockoutDay === null) {
      firstStockoutDay = d;
    }
    pts.push({ day: `D${d}`, dayNum: d, inv: rounded });
  }
  return { pts, firstStockoutDay };
}

function formatArrivalTiming(po: PurchaseOrder): {
  label: string;
  cls: string;
} {
  const actual = po.actualReceiptDay ?? po.promisedDay;
  const diff = actual - po.promisedDay;
  if (diff > 0) {
    return {
      label: `${po.poId} (+${po.quantity}) arrived ${diff}d LATE`,
      cls: 'bg-amber-100 text-amber-900',
    };
  }
  if (diff < 0) {
    return {
      label: `${po.poId} (+${po.quantity}) arrived ${Math.abs(diff)}d EARLY`,
      cls: 'bg-emerald-100 text-emerald-800',
    };
  }
  return {
    label: `${po.poId} (+${po.quantity}) arrived On Time`,
    cls: 'bg-blue-50 text-blue-700',
  };
}

function getLastWeekSummary(sku: SkuObservation, currentDay: number) {
  if (currentDay <= 0) return null;
  const start = Math.max(1, currentDay - 6);
  const snaps = sku.inventoryHistory.filter(
    (s) => s.day >= start && s.day <= currentDay
  );
  const demand = snaps.reduce((s, h) => s + h.demandQuantity, 0);
  const expected7d = Math.round(sku.demandStats.average * snaps.length);
  const unmet = snaps.reduce((s, h) => s + h.unmetQuantity, 0);
  const downtimeCost = snaps.reduce((s, h) => s + h.downtimeCost, 0);
  const arrivedPOs = sku.deliveredPurchaseOrders.filter(
    (po) =>
      po.actualReceiptDay !== undefined &&
      po.actualReceiptDay >= start &&
      po.actualReceiptDay <= currentDay
  );
  const overdueOpenPOs = sku.openPurchaseOrders.filter(
    (po) => currentDay > po.promisedDay
  );

  return {
    start,
    end: currentDay,
    demand,
    expected7d,
    unmet,
    downtimeCost,
    arrivedPOs,
    overdueOpenPOs,
  };
}

export function SingleCardPlayView({
  observation,
  decisions,
  onChangeDecision,
  onSubmit,
  onInspectSku,
  submitting,
  error,
}: SingleCardPlayViewProps) {
  const skuList = Object.values(observation.skus);
  const currency = observation.costModel.currencySymbol;
  const expeditesSelectedCount = Object.values(decisions).filter(
    (d) => Boolean(d.expeditePoId)
  ).length;

  const validateSingle = (
    sku: SkuObservation,
    dec: PlayerDecisionItem
  ): string | null => {
    if (dec.action === 'wait') return null;
    if (!Number.isInteger(dec.quantity) || dec.quantity < sku.moq) {
      return `Min order is ${sku.moq}`;
    }
    if (dec.quantity % sku.orderMultiple !== 0) {
      return `Multiple of ${sku.orderMultiple}`;
    }
    return null;
  };

  const hasValidationError = skuList.some(
    (sku) => validateSingle(sku, decisions[sku.skuId]) !== null
  );

  const nextStart = observation.currentDay + 1;
  const nextEnd = Math.min(observation.totalDays, observation.currentDay + 7);

  return (
    <div className="space-y-4">
      {/* What's Coming Up Strip */}
      <div className="bg-slate-900 text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>Coming Up — Round {observation.currentRound} (Days {nextStart}–{nextEnd}):</strong>{' '}
            {nextEnd - nextStart + 1} operating days ahead. Place orders now
            (arriving after supplier lead time) or wait.
          </span>
        </div>
        <div className="text-slate-300 font-medium">
          Remaining Rounds: {observation.remainingDecisions} of{' '}
          {observation.totalRounds}
        </div>
      </div>

      {/* Last-Week Operational Update Pills (Actual Demand + Late/Early POs) */}
      {observation.currentDay > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
            Last Round Actuals (Days {Math.max(1, observation.currentDay - 6)}–
            {observation.currentDay})
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            {skuList.map((sku) => {
              const summary = getLastWeekSummary(sku, observation.currentDay);
              if (!summary) return null;
              const demDiff = summary.demand - summary.expected7d;
              return (
                <div
                  key={sku.skuId}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{sku.name}</span>
                    {summary.unmet > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-semibold">
                        Short -{summary.unmet} ({currency}
                        {Math.round(summary.downtimeCost).toLocaleString()})
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                        100% Fulfilled
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium">
                      Actual Demand: <strong>{summary.demand}</strong> (vs ~
                      {summary.expected7d} avg,{' '}
                      <span
                        className={
                          demDiff > 15
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-500'
                        }
                      >
                        {demDiff >= 0 ? `+${demDiff}` : demDiff}
                      </span>
                      )
                    </span>
                  </div>

                  {summary.arrivedPOs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {summary.arrivedPOs.map((po) => {
                        const t = formatArrivalTiming(po);
                        return (
                          <span
                            key={po.poId}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${t.cls}`}
                          >
                            <PackageCheck className="w-3 h-3" />
                            {t.label}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {summary.overdueOpenPOs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {summary.overdueOpenPOs.map((po) => (
                        <span
                          key={po.poId}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-semibold"
                        >
                          <Clock className="w-3 h-3" />
                          {po.poId} DELAYED (+{observation.currentDay - po.promisedDay}d
                          overdue)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3 Unified Single Cards */}
      <div className="grid lg:grid-cols-3 gap-4">
        {skuList.map((sku) => {
          const dec = decisions[sku.skuId];
          const itemError = validateSingle(sku, dec);
          const presets = [
            sku.moq,
            sku.moq + sku.orderMultiple * 2,
            sku.moq + sku.orderMultiple * 4,
          ];
          const expectedIp =
            sku.inventoryPosition + (dec.action === 'order' ? dec.quantity : 0);
          const { pts: miniData, firstStockoutDay } = buildMiniProjection(
            sku,
            observation.currentDay,
            observation.totalDays,
            dec.action === 'order' ? dec.quantity : 0
          );
          const recentDemand14 = sku.demandHistory.slice(-14).map((d) => ({
            day: `D${d.day}`,
            qty: d.quantity,
          }));
          const lastDelivered =
            sku.deliveredPurchaseOrders[sku.deliveredPurchaseOrders.length - 1] ??
            null;
          const lastHistPo =
            sku.supplierHistory[sku.supplierHistory.length - 1] ?? null;
          const lastLtText = lastDelivered
            ? `${lastDelivered.actualReceiptDay! - lastDelivered.orderDay}d (promised ${
                lastDelivered.promisedDay - lastDelivered.orderDay
              }d)`
            : lastHistPo
            ? `${lastHistPo.actualLeadTime}d (promised ${lastHistPo.promisedLeadTime}d)`
            : '—';
          const lastOrderText = lastDelivered
            ? `+${lastDelivered.quantity} on D${lastDelivered.orderDay}`
            : sku.openPurchaseOrders[0]
            ? `+${sku.openPurchaseOrders[0].quantity} on D${sku.openPurchaseOrders[0].orderDay}`
            : lastHistPo
            ? `+${lastHistPo.quantity} on D${lastHistPo.orderDay}`
            : 'None';

          const expOpenPo = sku.openPurchaseOrders.find((p) => !p.expedited);
          const coverDays =
            sku.demandStats.average > 0
              ? (sku.onHand / sku.demandStats.average).toFixed(1)
              : '—';

          return (
            <div
              key={sku.skuId}
              className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-slate-900">
                      {sku.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {sku.partCode} • MOQ {sku.moq} (step {sku.orderMultiple})
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusBadgeClass(
                      sku.status
                    )}`}
                  >
                    {sku.status}
                  </span>
                </div>

                {/* Key Metrics */}
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                  <div>
                    <div className="text-[10px] text-slate-500">On-Hand</div>
                    <div className="font-bold text-slate-900">
                      {sku.onHand}{' '}
                      <span className="text-[10px] font-normal text-slate-500">
                        (~{coverDays}d)
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Open POs</div>
                    <div className="font-bold text-slate-900">
                      {sku.openPoQuantity}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Inv. Pos.</div>
                    <div className="font-bold text-blue-700">
                      {sku.inventoryPosition}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Avg Dem/d</div>
                    <div className="font-semibold text-slate-800">
                      {sku.demandStats.average}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">14d MA</div>
                    <div className="font-semibold text-slate-800">
                      {sku.demandStats.recentMovingAvg}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Avg / P90 LT</div>
                    <div className="font-semibold text-slate-800">
                      {sku.supplierStats.averageLeadTime}d /{' '}
                      {sku.supplierStats.p90LeadTime}d
                    </div>
                  </div>
                </div>

                {/* Last Order & Last Lead Time + Recent Demand Pattern */}
                <div className="mt-2.5 bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">
                      Last Order: <strong className="text-slate-800">{lastOrderText}</strong>
                    </span>
                    <span className="text-slate-500">
                      Last LT: <strong className="text-slate-800">{lastLtText}</strong>
                    </span>
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">
                    Recent Demand Pattern (Last 14 Days)
                  </div>
                  <div className="h-14 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={recentDemand14}>
                        <XAxis dataKey="day" hide />
                        <YAxis hide />
                        <Tooltip
                          contentStyle={{ fontSize: '10px', padding: '2px 6px' }}
                          formatter={(v) => [`${v} units`, 'Demand']}
                        />
                        <Bar
                          dataKey="qty"
                          fill="#64748b"
                          radius={[2, 2, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Open POs Pipeline Visibility */}
                <div className="mt-2.5 text-[11px] bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-200">
                  <div className="font-semibold text-slate-700 mb-1">
                    In-Transit Orders ({sku.openPurchaseOrders.length})
                  </div>
                  {sku.openPurchaseOrders.length === 0 ? (
                    <div className="text-slate-400">No open POs in transit</div>
                  ) : (
                    <div className="space-y-1">
                      {sku.openPurchaseOrders.map((po) => {
                        const isOverdue = observation.currentDay > po.promisedDay;
                        return (
                          <div
                            key={po.poId}
                            className="flex items-center justify-between"
                          >
                            <span className="font-mono text-slate-700">
                              {po.poId} (+{po.quantity})
                            </span>
                            {isOverdue ? (
                              <span className="font-semibold text-red-600">
                                Late (+{observation.currentDay - po.promisedDay}d
                                overdue)
                              </span>
                            ) : (
                              <span className="text-slate-600">
                                Due Day {po.promisedDay}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 14-day live projection sparkline with visible X & Y axes */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[10px] text-slate-600 mb-1">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      14-Day Projected Net Stock
                      <span
                        title="Blue line = projected net inventory assuming average daily demand and promised PO arrivals (plus your proposed order). Red dashed line = 0 stockout threshold."
                        className="text-slate-400 cursor-help"
                      >
                        <Info className="w-3 h-3" />
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectSku(sku.skuId)}
                      className="text-blue-600 hover:underline font-semibold cursor-pointer"
                    >
                      Full Charts →
                    </button>
                  </div>
                  <div className="h-32 w-full bg-slate-50/70 rounded-lg border border-slate-100 pr-2 pt-1">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={miniData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="day"
                          tick={{ fontSize: 9, fill: '#64748b' }}
                          interval={3}
                        />
                        <YAxis
                          tick={{ fontSize: 9, fill: '#64748b' }}
                          width={34}
                        />
                        <Tooltip
                          contentStyle={{ fontSize: '11px', padding: '4px 8px' }}
                          formatter={(v) => [`${v} units`, 'Projected Stock']}
                        />
                        <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="3 3" />
                        <Line
                          type="monotone"
                          dataKey="inv"
                          stroke="#2563eb"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500">
                      X: Day • Y: Net Units • Red: 0 line
                    </span>
                    {firstStockoutDay ? (
                      <span className="font-semibold text-red-600">
                        Hits 0 ~Day {firstStockoutDay}
                      </span>
                    ) : (
                      <span className="font-semibold text-emerald-700">
                        Covers 14d+
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Order Controls */}
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeDecision(sku.skuId, {
                        ...dec,
                        action: 'wait',
                        quantity: 0,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      dec.action === 'wait'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Wait (0)
                  </button>
                  {presets.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() =>
                        onChangeDecision(sku.skuId, {
                          ...dec,
                          action: 'order',
                          quantity: q,
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        dec.action === 'order' && dec.quantity === q
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      +{q}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    step={sku.orderMultiple}
                    value={dec.quantity}
                    onChange={(e) => {
                      const val = Math.max(
                        0,
                        Math.floor(Number(e.target.value) || 0)
                      );
                      onChangeDecision(sku.skuId, {
                        ...dec,
                        action: val === 0 ? 'wait' : 'order',
                        quantity: val,
                      });
                    }}
                    className="w-28 px-2.5 py-1.5 text-sm font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                  <div className="text-xs text-slate-600">
                    IP after:{' '}
                    <strong className="text-blue-700">{expectedIp}</strong>
                  </div>
                </div>

                {itemError && (
                  <div className="text-[11px] text-red-600 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {itemError}
                  </div>
                )}

                {observation.expeditingEnabled && expOpenPo && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 bg-amber-50/60 border border-amber-200 rounded-lg px-2.5 py-1.5 cursor-pointer">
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
                      Expedite {expOpenPo.poId} ({expOpenPo.quantity})
                    </span>
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Submit Bar (Instant Submit, no confirm step) */}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-slate-600">
          Round {observation.currentRound} of {observation.totalRounds} •
          Submitting advances 7 simulated days immediately.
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
            : `Submit Round ${observation.currentRound} Decisions`}
        </button>
      </div>
    </div>
  );
}
