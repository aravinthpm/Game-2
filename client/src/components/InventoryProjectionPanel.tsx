import { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PlayerDecisionItem, SkuObservation } from '../types';

interface InventoryProjectionPanelProps {
  sku: SkuObservation;
  currentDay: number;
  totalDays: number;
  proposedDecision: PlayerDecisionItem;
}

export function InventoryProjectionPanel({
  sku,
  currentDay,
  totalDays,
  proposedDecision,
}: InventoryProjectionPanelProps) {
  // Build projection chart combining actual observed history (0..currentDay)
  // and uncertain forward projection (currentDay+1..totalDays) based ONLY on visible info
  const projectionData = useMemo(() => {
    const rows: Array<{
      day: number;
      label: string;
      actualInv: number | null;
      projectedInv: number | null;
      uncertaintyRange: [number, number] | null;
      incomingOrderQty: number;
    }> = [];

    const avgDaily = sku.demandStats.average;
    const stdDaily = sku.demandStats.stdDev;
    const avgLt = Math.round(sku.supplierStats.averageLeadTime);

    // Map confirmed open POs by promised day
    const incomingByDay = new Map<number, number>();
    for (const po of sku.openPurchaseOrders) {
      const arrival = Math.max(currentDay + 1, po.promisedDay);
      incomingByDay.set(arrival, (incomingByDay.get(arrival) ?? 0) + po.quantity);
    }
    // Add player's proposed order at currentDay + avgLt so chart updates immediately!
    if (proposedDecision.action === 'order' && proposedDecision.quantity > 0) {
      const estArrival = currentDay + avgLt;
      if (estArrival <= totalDays) {
        incomingByDay.set(
          estArrival,
          (incomingByDay.get(estArrival) ?? 0) + proposedDecision.quantity
        );
      }
    }

    // Historical actuals up to currentDay
    for (const snap of sku.inventoryHistory) {
      rows.push({
        day: snap.day,
        label: `D${snap.day}`,
        actualInv: snap.endingOnHand - snap.backorders,
        projectedInv: snap.day === currentDay ? snap.endingOnHand - snap.backorders : null,
        uncertaintyRange:
          snap.day === currentDay
            ? [snap.endingOnHand - snap.backorders, snap.endingOnHand - snap.backorders]
            : null,
        incomingOrderQty: snap.receivedQuantity,
      });
    }

    // Forward projection from currentDay + 1 to totalDays
    let projLevel = sku.onHand - sku.backorders;
    for (let d = currentDay + 1; d <= totalDays; d++) {
      const incoming = incomingByDay.get(d) ?? 0;
      projLevel = projLevel + incoming - avgDaily;
      const horizonStep = d - currentDay;
      const band = 1.28 * stdDaily * Math.sqrt(horizonStep); // ~80% uncertainty band
      rows.push({
        day: d,
        label: `D${d}`,
        actualInv: null,
        projectedInv: Math.round(projLevel),
        uncertaintyRange: [
          Math.round(projLevel - band),
          Math.round(projLevel + band),
        ],
        incomingOrderQty: incoming,
      });
    }

    return rows;
  }, [sku, currentDay, totalDays, proposedDecision]);

  // Weekly production schedule summary
  const weeklySchedule = useMemo(() => {
    const weeks = [];
    for (let w = 0; w < 4; w++) {
      const start = w * 7 + 1;
      const end = (w + 1) * 7;
      const slice = sku.productionSchedule.filter(
        (p) => p.day >= start && p.day <= end
      );
      const totalQty = slice.reduce((s, p) => s + p.requiredQuantity, 0);
      const allActual = slice.every((p) => p.isActual);
      weeks.push({
        weekLabel: `Week ${w + 1} (D${start}–D${end})`,
        totalQty,
        avgDaily: Math.round((totalQty / Math.max(1, slice.length)) * 10) / 10,
        status: allActual ? 'Actual' : 'Planned Baseline',
      });
    }
    return weeks;
  }, [sku.productionSchedule]);

  return (
    <div className="space-y-5">
      {/* Inventory Position Breakdown */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Current Inventory State — {sku.name} ({sku.partCode})
            </h3>
            <p className="text-xs text-slate-500">
              Inventory Position = On-Hand ({sku.onHand}) + Open POs (
              {sku.openPoQuantity}) − Reserved ({sku.reserved}) − Backorders (
              {sku.backorders}) ={' '}
              <strong className="text-slate-900">
                {sku.inventoryPosition} {sku.unit}
              </strong>
            </p>
          </div>
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
            MOQ: <strong>{sku.moq}</strong> • Multiple:{' '}
            <strong>{sku.orderMultiple}</strong> • Consumption Rate:{' '}
            <strong>{sku.consumptionRatePerHour} {sku.unit}/hr</strong>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'On-Hand Inventory', value: `${sku.onHand} ${sku.unit}` },
            { label: 'Reserved Inventory', value: `${sku.reserved} ${sku.unit}` },
            { label: 'Open Purchase Orders', value: `${sku.openPoQuantity} ${sku.unit}` },
            {
              label: 'Backorders',
              value: `${sku.backorders} ${sku.unit}`,
              alert: sku.backorders > 0,
            },
            {
              label: 'Inventory Position',
              value: `${sku.inventoryPosition} ${sku.unit}`,
              highlight: true,
            },
          ].map((card) => (
            <div
              key={card.label}
              className={`rounded-lg p-3.5 border ${
                card.alert
                  ? 'bg-red-50 border-red-200'
                  : card.highlight
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div
                className={`text-[11px] font-medium ${
                  card.highlight
                    ? 'text-slate-300'
                    : card.alert
                    ? 'text-red-700'
                    : 'text-slate-500'
                }`}
              >
                {card.label}
              </div>
              <div
                className={`mt-1 text-base font-bold ${
                  card.highlight
                    ? 'text-white'
                    : card.alert
                    ? 'text-red-900'
                    : 'text-slate-900'
                }`}
              >
                {card.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Inventory Projection Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="mb-3">
          <h3 className="text-base font-semibold text-slate-900">
            Inventory Projection (28-Day Horizon)
          </h3>
          <p className="text-xs text-slate-500">
            Solid line = observed actual inventory. Dashed line &amp; shaded
            band = projected trajectory using historical average demand and
            promised PO arrivals (negative values indicate unmet requirements,
            not physical stock). Updates live with your proposed order.
          </p>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={projectionData}
              margin={{ top: 10, right: 16, left: 0, bottom: 18 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                label={{
                  value: 'Simulation Day',
                  position: 'insideBottom',
                  offset: -10,
                  fontSize: 11,
                  fill: '#64748b',
                }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                label={{
                  value: `Net Inventory (${sku.unit})`,
                  angle: -90,
                  position: 'insideLeft',
                  offset: 10,
                  fontSize: 11,
                  fill: '#64748b',
                }}
              />
              <Tooltip
                contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
              />
              <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: '12px' }} />
              <ReferenceLine
                y={0}
                stroke="#ef4444"
                strokeWidth={1.5}
                label={{
                  value: 'Zero Inventory',
                  position: 'insideTopRight',
                  fontSize: 10,
                  fill: '#ef4444',
                }}
              />
              <Area
                type="monotone"
                dataKey="uncertaintyRange"
                name="Projected Uncertainty Band (80%)"
                fill="#93c5fd"
                stroke="none"
                fillOpacity={0.25}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="actualInv"
                name="Actual Observed Inventory"
                stroke="#0f172a"
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="projectedInv"
                name="Projected Inventory (Expected)"
                stroke="#2563eb"
                strokeWidth={2}
                strokeDasharray="5 5"
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Production Requirements & Open POs */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Production Requirements Schedule ({sku.name})
          </h3>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3 font-semibold">Period</th>
                <th className="py-2 px-3 font-semibold">Required Qty</th>
                <th className="py-2 px-3 font-semibold">Avg / Day</th>
                <th className="py-2 px-3 font-semibold">Basis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {weeklySchedule.map((w) => (
                <tr key={w.weekLabel}>
                  <td className="py-2 px-3 font-medium text-slate-900">
                    {w.weekLabel}
                  </td>
                  <td className="py-2 px-3 font-semibold text-slate-800">
                    {w.totalQty} {sku.unit}
                  </td>
                  <td className="py-2 px-3 text-slate-600">{w.avgDaily}</td>
                  <td className="py-2 px-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        w.status === 'Actual'
                          ? 'bg-slate-100 text-slate-800'
                          : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {w.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[11px] text-slate-500">
            Note: Planned baseline reflects nominal MRP expectations; actual
            daily consumption is subject to operational variability.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Open Purchase Orders ({sku.openPurchaseOrders.length})
          </h3>
          {sku.openPurchaseOrders.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
              No open purchase orders currently in transit for {sku.name}.
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 font-semibold">PO ID</th>
                  <th className="py-2 px-3 font-semibold">Ordered</th>
                  <th className="py-2 px-3 font-semibold">Promised Day</th>
                  <th className="py-2 px-3 font-semibold">Qty</th>
                  <th className="py-2 px-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sku.openPurchaseOrders.map((po) => (
                  <tr key={po.poId}>
                    <td className="py-2 px-3 font-mono text-slate-800">
                      {po.poId}
                    </td>
                    <td className="py-2 px-3 text-slate-600">
                      Day {po.orderDay}
                    </td>
                    <td className="py-2 px-3 text-slate-600">
                      Day {po.promisedDay} ({po.promisedDateLabel})
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-900">
                      {po.quantity}
                    </td>
                    <td className="py-2 px-3">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700">
                        {po.expedited ? 'Expedited' : 'In Transit'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
