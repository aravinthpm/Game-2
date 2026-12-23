import { computeFinalPerformance } from './scoring.js';
import {
  advanceSimulationRound,
  buildObservation,
  createSimulationState,
} from './simulation.js';
import { quantile } from './stats.js';
import type {
  BenchmarkComparisonItem,
  GameObservation,
  PlayerDecisionItem,
  ScenarioConfig,
  SkuObservation,
} from './types.js';

export interface ReplenishmentPolicy {
  id: string;
  name: string;
  description: string;
  decide(observation: GameObservation): PlayerDecisionItem[];
}

function roundToMultiple(
  rawQty: number,
  moq: number,
  multiple: number
): number {
  if (rawQty <= 0) return 0;
  const atLeastMoq = Math.max(moq, rawQty);
  return Math.ceil(atLeastMoq / multiple) * multiple;
}

/** 1. Basic average-demand reorder point: ROP = d_avg * L_promised */
const basicAvgRopPolicy: ReplenishmentPolicy = {
  id: 'basic_avg_rop',
  name: 'Basic Average-Demand ROP',
  description:
    'Orders when Inventory Position falls below average daily demand × promised lead time, with no safety buffer.',
  decide(obs) {
    return Object.values(obs.skus).map((sku) => {
      const promisedLt =
        sku.supplierHistory[0]?.promisedLeadTime ??
        sku.supplierStats.averageLeadTime;
      const rop = sku.demandStats.average * promisedLt;
      const target = sku.demandStats.average * (promisedLt + 7);
      if (sku.inventoryPosition <= rop) {
        const qty = roundToMultiple(
          target - sku.inventoryPosition,
          sku.moq,
          sku.orderMultiple
        );
        return { skuId: sku.skuId, action: 'order', quantity: qty };
      }
      return { skuId: sku.skuId, action: 'wait', quantity: 0 };
    });
  },
};

/** 2. Historical lead-time-based ROP: ROP = d_avg * L_actual_avg */
const historicalLtRopPolicy: ReplenishmentPolicy = {
  id: 'historical_lt_rop',
  name: 'Historical Lead-Time ROP',
  description:
    'Uses historical average actual lead time instead of promised lead time, without variability safety stock.',
  decide(obs) {
    return Object.values(obs.skus).map((sku) => {
      const l = sku.supplierStats.averageLeadTime;
      const d = sku.demandStats.average;
      const rop = d * (l + 3);
      const target = d * (l + 9);
      if (sku.inventoryPosition <= rop) {
        const qty = roundToMultiple(
          target - sku.inventoryPosition,
          sku.moq,
          sku.orderMultiple
        );
        return { skuId: sku.skuId, action: 'order', quantity: qty };
      }
      return { skuId: sku.skuId, action: 'wait', quantity: 0 };
    });
  },
};

/** 3. Safety-stock-based policy: ROP = d*L + z * sqrt(L*sigma_d^2 + d^2*sigma_L^2) */
const safetyStockPolicy: ReplenishmentPolicy = {
  id: 'safety_stock_rop',
  name: 'Classical Safety Stock (z = 1.65)',
  description:
    'Applies the independent demand & lead-time safety stock formula at 95% cycle service level (z = 1.65).',
  decide(obs) {
    const z = 1.65;
    return Object.values(obs.skus).map((sku) => {
      const d = sku.demandStats.average;
      const sd = sku.demandStats.stdDev;
      const l = sku.supplierStats.averageLeadTime;
      const sl = sku.supplierStats.stdDevLeadTime;
      const ss = z * Math.sqrt(l * sd * sd + d * d * sl * sl);
      const rop = d * l + ss;
      const reviewCover = d * 7;
      if (sku.inventoryPosition <= rop + reviewCover * 0.5) {
        const qty = roundToMultiple(
          rop + reviewCover - sku.inventoryPosition,
          sku.moq,
          sku.orderMultiple
        );
        return { skuId: sku.skuId, action: 'order', quantity: qty };
      }
      return { skuId: sku.skuId, action: 'wait', quantity: 0 };
    });
  },
};

/** Helper: empirical quantile of cumulative demand over bootstrapped historical lead times */
function empiricalDltQuantile(sku: SkuObservation, alpha: number): number {
  const demands = sku.demandHistory.map((d) => d.quantity);
  const lts = sku.supplierHistory.map((s) => s.actualLeadTime);
  if (demands.length === 0 || lts.length === 0) return 0;

  const samples: number[] = [];
  for (const lt of lts) {
    const window = Math.max(1, Math.round(lt));
    // Sample sliding windows across demand history
    const step = Math.max(1, Math.floor(demands.length / 25));
    for (let i = 0; i <= demands.length - window; i += step) {
      let sum = 0;
      for (let j = 0; j < window; j++) sum += demands[i + j];
      samples.push(sum);
    }
  }
  samples.sort((a, b) => a - b);
  return quantile(samples, alpha);
}

/** 4. Empirical quantile policy: ROP = Q_alpha(Demand during random lead time) */
const empiricalQuantilePolicy: ReplenishmentPolicy = {
  id: 'empirical_quantile',
  name: 'Empirical Quantile Policy (Q90)',
  description:
    'Bootstraps cumulative demand over empirical lead-time distributions and orders to cover the 90th percentile.',
  decide(obs) {
    return Object.values(obs.skus).map((sku) => {
      const q90 = empiricalDltQuantile(sku, 0.9);
      const reviewDemand = sku.demandStats.average * 7;
      const trigger = q90 + reviewDemand * 0.5;
      if (sku.inventoryPosition <= trigger) {
        const qty = roundToMultiple(
          q90 + reviewDemand - sku.inventoryPosition,
          sku.moq,
          sku.orderMultiple
        );
        return { skuId: sku.skuId, action: 'order', quantity: qty };
      }
      return { skuId: sku.skuId, action: 'wait', quantity: 0 };
    });
  },
};

/** 5. Seasonal demand-aware policy: detects recurring peaks in history */
function detectSeasonalMultiplier(sku: SkuObservation, currentDay: number): number {
  const hist = sku.demandHistory;
  if (hist.length < 180) return 1;
  const overallAvg = sku.demandStats.average || 1;
  // Check if ~90 days ago (+-10 days from currentDay) had significantly elevated demand
  const targetDayAgo = currentDay - 90;
  const window = hist.filter(
    (h) => h.day >= targetDayAgo - 7 && h.day <= targetDayAgo + 14
  );
  if (window.length === 0) return 1;
  const windowAvg =
    window.reduce((s, h) => s + h.quantity, 0) / window.length;
  return windowAvg > overallAvg * 1.45 ? windowAvg / overallAvg : 1;
}

const seasonalAwarePolicy: ReplenishmentPolicy = {
  id: 'seasonal_aware',
  name: 'Seasonal Demand-Aware Policy',
  description:
    'Checks historical calendar cycles for recurring demand surges and scales cover ahead of peak windows.',
  decide(obs) {
    return Object.values(obs.skus).map((sku) => {
      const mult = detectSeasonalMultiplier(sku, obs.currentDay);
      const effDemand = Math.max(
        sku.demandStats.recentMovingAvg,
        sku.demandStats.average * mult
      );
      const effLt =
        mult > 1.3
          ? sku.supplierStats.p90LeadTime
          : sku.supplierStats.averageLeadTime;
      const targetCover = effDemand * (effLt + 8);
      if (sku.inventoryPosition <= effDemand * (effLt + 4)) {
        const qty = roundToMultiple(
          targetCover - sku.inventoryPosition,
          sku.moq,
          sku.orderMultiple
        );
        return { skuId: sku.skuId, action: 'order', quantity: qty };
      }
      return { skuId: sku.skuId, action: 'wait', quantity: 0 };
    });
  },
};

/** 6. Gagan Labs reference policy */
const gaganLabsReferencePolicy: ReplenishmentPolicy = {
  id: 'gagan_labs_ref',
  name: 'Gagan Labs Reference Policy',
  description: 'Reference benchmark policy.',
  decide(obs) {
    const remainingDays = Math.max(1, obs.totalDays - obs.currentDay);
    return Object.values(obs.skus).map((sku) => {
      const mult = detectSeasonalMultiplier(sku, obs.currentDay);
      const isSpikeProne = sku.demandStats.zeroPercent > 35;

      const q90 = empiricalDltQuantile(sku, 0.92);
      const baseDaily =
        mult > 1.3
          ? Math.max(
              sku.demandStats.recentMovingAvg,
              sku.demandStats.average * mult * 0.98
            )
          : sku.demandStats.average;

      const effectiveLt =
        mult > 1.3
          ? sku.supplierStats.p90LeadTime + 1
          : isSpikeProne
          ? sku.supplierStats.p90LeadTime
          : sku.supplierStats.averageLeadTime + sku.supplierStats.stdDevLeadTime;

      const reviewHorizon = Math.min(8, remainingDays);
      const safetyBuffer = isSpikeProne
        ? Math.max(q90 * 0.85, baseDaily * 6)
        : mult > 1.3
        ? Math.max(q90 * 0.65, sku.demandStats.stdDev * 3.5)
        : Math.max(q90 * 0.4, sku.demandStats.stdDev * 2.5);

      const rop = baseDaily * effectiveLt + safetyBuffer;
      const targetPosition = Math.min(
        baseDaily * (remainingDays + 3),
        rop + baseDaily * reviewHorizon
      );

      if (sku.inventoryPosition <= rop) {
        const qty = roundToMultiple(
          targetPosition - sku.inventoryPosition,
          sku.moq,
          sku.orderMultiple
        );
        if (qty > 0) {
          return { skuId: sku.skuId, action: 'order', quantity: qty };
        }
      }
      return { skuId: sku.skuId, action: 'wait', quantity: 0 };
    });
  },
};

export const BENCHMARK_POLICIES: ReplenishmentPolicy[] = [
  basicAvgRopPolicy,
  historicalLtRopPolicy,
  safetyStockPolicy,
  empiricalQuantilePolicy,
  seasonalAwarePolicy,
  gaganLabsReferencePolicy,
];

export function runPolicyOnScenario(
  policy: ReplenishmentPolicy,
  scenario: ScenarioConfig,
  seed: number
) {
  const sim = createSimulationState(`bench-${policy.id}`, 'benchmark', scenario, seed);
  while (sim.status === 'in_progress') {
    const obs = buildObservation(sim);
    const decisions = policy.decide(obs);
    advanceSimulationRound(sim, decisions);
  }
  return computeFinalPerformance(sim);
}

export function runAllBenchmarks(
  scenario: ScenarioConfig,
  seed: number,
  playerCost: number,
  playerFillRate: number
): BenchmarkComparisonItem[] {
  return BENCHMARK_POLICIES.map((policy) => {
    const perf = runPolicyOnScenario(policy, scenario, seed);
    return {
      policyId: policy.id,
      policyName: policy.name,
      description: policy.description,
      totalCost: perf.overallCost.totalCost,
      fillRate: perf.overallFillRate,
      downtimeHours: perf.totalDowntimeHours,
      averageInventory: perf.averageInventory,
      ordersPlaced: perf.totalOrdersPlaced,
      score: perf.score.totalScore,
      costDifferenceVsPlayer:
        Math.round((perf.overallCost.totalCost - playerCost) * 100) / 100,
      serviceLevelDifferenceVsPlayer:
        Math.round((perf.overallFillRate - playerFillRate) * 10000) / 100, // in percentage points
    };
  });
}
