import {
  getCostBreakdownForState,
  type SimulationState,
} from './simulation.js';
import type {
  FinalPerformanceResult,
  ScoreBreakdown,
  SkuId,
  SkuPerformanceMetrics,
} from './types.js';

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, v));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeFinalPerformance(
  state: SimulationState
): FinalPerformanceResult {
  const overallCost = getCostBreakdownForState(state);
  const skuMetrics = {} as Record<SkuId, SkuPerformanceMetrics>;

  let sumDemand = 0;
  let sumAllocated = 0;
  let sumUnmet = 0;
  let sumDowntimeHours = 0;
  let sumStockoutDays = 0;
  let sumAvgInv = 0;
  let sumOrdersPlaced = 0;

  let totalEfficiencyScore = 0;
  let totalDisciplineScore = 0;

  for (const sku of state.scenario.skus) {
    const rt = state.skuStates[sku.id];
    const simSnaps = rt.inventoryHistory.filter((s) => s.day >= 1);

    const holdingCost = simSnaps.reduce((s, h) => s + h.holdingCost, 0);
    const downtimeCost = simSnaps.reduce((s, h) => s + h.downtimeCost, 0);
    const totalSkuCost =
      holdingCost + downtimeCost + rt.totalOrderAdminCost + rt.totalExpeditingCost;

    const totalDemand = simSnaps.reduce((s, h) => s + h.demandQuantity, 0);
    const totalAllocated = simSnaps.reduce((s, h) => s + h.allocatedQuantity, 0);
    const totalUnmet = simSnaps.reduce((s, h) => s + h.unmetQuantity, 0);
    const downtimeHours = simSnaps.reduce((s, h) => s + h.downtimeHours, 0);
    const stockoutDays = simSnaps.filter((h) => h.unmetQuantity > 0).length;
    const avgInv =
      simSnaps.reduce((s, h) => s + h.endingOnHand, 0) /
      Math.max(1, simSnaps.length);
    const endingInv =
      simSnaps.length > 0
        ? simSnaps[simSnaps.length - 1].endingOnHand
        : rt.onHand;

    // Excess inventory: ending inventory above 10 days of average daily demand
    const avgDailyDem = totalDemand / Math.max(1, simSnaps.length);
    const targetMaxEnding = avgDailyDem * 10;
    const excessInv = Math.max(0, endingInv - targetMaxEnding);

    const fillRate =
      totalDemand > 0 ? Math.min(1, totalAllocated / totalDemand) : 1;
    const continuity =
      1 - stockoutDays / Math.max(1, simSnaps.length);

    // Inventory efficiency curve: optimal average days-of-supply ~ 5 to 10 days
    const avgDos = avgDailyDem > 0 ? avgInv / avgDailyDem : 10;
    let invEff = 100;
    if (avgDos < 4) {
      // Too lean (risky / starved)
      invEff = clamp((avgDos / 4) * 75);
    } else if (avgDos <= 10) {
      invEff = 100;
    } else {
      // Steeply penalize excessive holding / working capital tie-up
      invEff = clamp(100 - (avgDos - 10) * 9);
    }
    // Additional penalty for excessive ending inventory
    if (excessInv > avgDailyDem * 5) {
      invEff = clamp(invEff - 20);
    }
    totalEfficiencyScore += invEff;

    // Planning discipline: penalize >4 orders per 28 days, 0 orders when stockouts occur, or chronic over-ordering
    const maxReasonableOrders = Math.ceil((state.scenario.totalDays / 28) * 4);
    let disc = 90;
    if (rt.ordersPlaced === 0 && stockoutDays > 0) {
      disc -= 50;
    } else if (rt.ordersPlaced > maxReasonableOrders) {
      disc -= (rt.ordersPlaced - maxReasonableOrders) * 15;
    }
    if (avgDos > 13) {
      disc -= Math.min(50, (avgDos - 13) * 6);
    }
    if (stockoutDays === 0 && avgDos <= 11) {
      disc += 10;
    }
    totalDisciplineScore += clamp(disc);

    skuMetrics[sku.id] = {
      skuId: sku.id,
      skuName: sku.name,
      totalCost: round2(totalSkuCost),
      holdingCost: round2(holdingCost),
      orderAdminCost: round2(rt.totalOrderAdminCost),
      downtimeCost: round2(downtimeCost),
      expeditingCost: round2(rt.totalExpeditingCost),
      fillRate: round2(fillRate),
      productionContinuity: round2(continuity),
      stockoutDays,
      downtimeHours: round2(downtimeHours),
      averageInventory: round2(avgInv),
      endingInventory: endingInv,
      excessInventory: round2(excessInv),
      ordersPlaced: rt.ordersPlaced,
      totalDemand,
      totalAllocated,
      totalUnmet,
    };

    sumDemand += totalDemand;
    sumAllocated += totalAllocated;
    sumUnmet += totalUnmet;
    sumDowntimeHours += downtimeHours;
    sumStockoutDays += stockoutDays;
    sumAvgInv += avgInv;
    sumOrdersPlaced += rt.ordersPlaced;
  }

  const numSkus = Math.max(1, state.scenario.skus.length);
  const overallFillRate = sumDemand > 0 ? Math.min(1, sumAllocated / sumDemand) : 1;
  const maxPossibleStockoutDays = numSkus * state.scenario.totalDays;
  const overallContinuity = 1 - sumStockoutDays / Math.max(1, maxPossibleStockoutDays);

  // Continuity score (40%): combines fill rate and stockout-free days
  const continuityScore = clamp(
    (overallFillRate * 0.65 + overallContinuity * 0.35) * 100
  );

  // Inventory efficiency score (25%)
  const inventoryEfficiencyScore = clamp(totalEfficiencyScore / numSkus);

  // Operating cost score (25%): scaled by horizon length
  const horizonScale = Math.max(1, state.scenario.totalDays / 28);
  const idealCost = 35000 * horizonScale;
  const worstCost = 320000 * horizonScale;
  const operatingCostScore = clamp(
    100 * (1 - (overallCost.totalCost - idealCost) / (worstCost - idealCost))
  );

  // Planning discipline score (10%)
  const planningDisciplineScore = clamp(totalDisciplineScore / numSkus);

  let totalScore = round2(
    continuityScore * 0.4 +
      inventoryEfficiencyScore * 0.25 +
      operatingCostScore * 0.25 +
      planningDisciplineScore * 0.1
  );

  // Overstocking / Working-Capital Trap Guardrail:
  // Blindly hoarding inventory every round cannot win even with 100% continuity
  if (inventoryEfficiencyScore < 45) {
    totalScore = round2(
      Math.min(totalScore, 42 + inventoryEfficiencyScore * 0.25)
    );
  }

  const score: ScoreBreakdown = {
    totalScore,
    productionContinuityScore: round2(continuityScore),
    inventoryEfficiencyScore: round2(inventoryEfficiencyScore),
    operatingCostScore: round2(operatingCostScore),
    planningDisciplineScore: round2(planningDisciplineScore),
    meetsMinimumServiceLevel: overallFillRate >= 0.95,
  };

  return {
    score,
    overallCost,
    overallFillRate: round2(overallFillRate),
    overallContinuity: round2(overallContinuity),
    totalDowntimeHours: round2(sumDowntimeHours),
    totalStockoutDays: sumStockoutDays,
    averageInventory: round2(sumAvgInv),
    totalOrdersPlaced: sumOrdersPlaced,
    skuMetrics,
  };
}
