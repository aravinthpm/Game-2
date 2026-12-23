import { SeededPRNG } from './prng.js';
import type {
  DemandRecord,
  ScenarioConfig,
  SkuConfig,
  SkuId,
  SupplierDeliveryRecord,
} from './types.js';

/** Reference anchor date for readable calendar labels (Day 0 = Oct 31, Day 1 = Nov 1) */
const BASE_EPOCH_MS = Date.UTC(2025, 9, 31); // 2025-10-31

export function formatDayLabel(day: number): string {
  const dt = new Date(BASE_EPOCH_MS + day * 86400_000);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${months[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

export function isSeasonalPeakDay(sku: SkuConfig, day: number): boolean {
  const dp = sku.demandProfile;
  if (dp.type !== 'seasonal') return false;
  const cycle = dp.cycleDays ?? 90;
  const peakDuration = dp.peakDurationDays ?? 28;
  const offset = dp.phaseOffsetDays ?? 0;
  const phase = (((day + offset) % cycle) + cycle) % cycle;
  return phase < peakDuration;
}

/** Smooth seasonal multiplier (0..1) so peaks ramp naturally */
export function seasonalIntensity(sku: SkuConfig, day: number): number {
  const dp = sku.demandProfile;
  if (dp.type !== 'seasonal') return 0;
  const cycle = dp.cycleDays ?? 90;
  const peakDuration = dp.peakDurationDays ?? 28;
  const offset = dp.phaseOffsetDays ?? 0;
  const phase = (((day + offset) % cycle) + cycle) % cycle;
  if (phase >= peakDuration) return 0;
  // Bell-like ramp inside peak window
  const mid = peakDuration / 2;
  const dist = Math.abs(phase - mid) / mid;
  return Math.max(0.25, 1 - 0.55 * dist * dist);
}

export function sampleDailyDemand(
  sku: SkuConfig,
  day: number,
  rng: SeededPRNG
): number {
  const dp = sku.demandProfile;
  if (dp.type === 'stable') {
    const minVal = dp.minDemand ?? 0;
    return Math.max(minVal, Math.round(rng.nextNormal(dp.baseMean, dp.stdDev)));
  }

  if (dp.type === 'seasonal') {
    const intensity = seasonalIntensity(sku, day);
    const peakMean = dp.peakMean ?? dp.baseMean * 2.2;
    const targetMean = dp.baseMean + intensity * (peakMean - dp.baseMean);
    const minVal = dp.minDemand ?? 0;
    return Math.max(minVal, Math.round(rng.nextNormal(targetMean, dp.stdDev)));
  }

  // intermittent
  const zeroProb = dp.zeroProb ?? 0.6;
  const spikeProb = dp.spikeProb ?? 0.1;
  const u = rng.next();
  if (u < zeroProb) return 0;
  if (u > 1 - spikeProb) {
    return rng.nextInt(dp.spikeMin ?? 50, dp.spikeMax ?? 90);
  }
  return Math.max(1, Math.round(rng.nextNormal(dp.baseMean, dp.stdDev)));
}

export function sampleLeadTime(
  sku: SkuConfig,
  orderDay: number,
  rng: SeededPRNG
): number {
  const lt = sku.leadTimeProfile;
  if (lt.type === 'predictable') {
    return rng.nextClampedInt(lt.meanDays, lt.stdDevDays, lt.minDays, lt.maxDays);
  }

  if (lt.type === 'seasonal_correlated') {
    const intensity = seasonalIntensity(sku, orderDay);
    const mean =
      lt.meanDays + intensity * ((lt.peakMeanDays ?? lt.meanDays + 3.5) - lt.meanDays);
    const std =
      lt.stdDevDays +
      intensity * ((lt.peakStdDevDays ?? lt.stdDevDays + 1) - lt.stdDevDays);
    return rng.nextClampedInt(mean, std, lt.minDays, lt.maxDays);
  }

  // variable
  return rng.nextClampedInt(lt.meanDays, lt.stdDevDays, lt.minDays, lt.maxDays);
}

export interface GeneratedExogenousScenario {
  demandHistory: Record<SkuId, DemandRecord[]>;
  supplierHistory: Record<SkuId, SupplierDeliveryRecord[]>;
  futureDemand: Record<SkuId, number[]>; // index 0 = day 1 .. index 27 = day 28
  /** Pre-generated deterministic lead times per SKU per order day (1..28) so player decisions don't perturb PRNG stream */
  futureLeadTimeByOrderDay: Record<SkuId, Record<number, number>>;
  /** Pre-generated expedite reductions per SKU per order day */
  futureExpediteReductionByOrderDay: Record<SkuId, Record<number, number>>;
}

export function generateExogenousScenario(
  scenario: ScenarioConfig,
  seed: number
): GeneratedExogenousScenario {
  const rng = new SeededPRNG(seed);

  const demandHistory = {} as Record<SkuId, DemandRecord[]>;
  const supplierHistory = {} as Record<SkuId, SupplierDeliveryRecord[]>;
  const futureDemand = {} as Record<SkuId, number[]>;
  const futureLeadTimeByOrderDay = {} as Record<SkuId, Record<number, number>>;
  const futureExpediteReductionByOrderDay = {} as Record<
    SkuId,
    Record<number, number>
  >;

  for (const sku of scenario.skus) {
    // 1. Historical demand: -historyDays .. -1
    const histDem: DemandRecord[] = [];
    for (let d = -scenario.historyDays; d <= -1; d++) {
      histDem.push({
        day: d,
        dateLabel: formatDayLabel(d),
        quantity: sampleDailyDemand(sku, d, rng),
      });
    }
    demandHistory[sku.id] = histDem;

    // 2. Historical PO deliveries (roughly every 8-13 days across history)
    const histSup: SupplierDeliveryRecord[] = [];
    let poCounter = 1001;
    let cursorDay = -scenario.historyDays + 3;
    while (cursorDay <= -12) {
      const actualLt = sampleLeadTime(sku, cursorDay, rng);
      const promisedLt = sku.leadTimeProfile.promisedDays;
      const promisedDay = cursorDay + promisedLt;
      const receiptDay = cursorDay + actualLt;
      const delayDays = Math.max(0, actualLt - promisedLt);
      const qty =
        sku.moq +
        rng.nextInt(0, 3) * sku.orderMultiple;

      histSup.push({
        poId: `PO-${sku.id.slice(-1)}-${poCounter++}`,
        skuId: sku.id,
        orderDay: cursorDay,
        orderDateLabel: formatDayLabel(cursorDay),
        promisedDay,
        promisedDateLabel: formatDayLabel(promisedDay),
        actualReceiptDay: receiptDay,
        actualReceiptDateLabel: formatDayLabel(receiptDay),
        promisedLeadTime: promisedLt,
        actualLeadTime: actualLt,
        delayDays,
        onTime: actualLt <= promisedLt,
        quantity: qty,
      });

      cursorDay += rng.nextInt(8, 13);
    }
    supplierHistory[sku.id] = histSup;

    // 3. Hidden future demand for Day 1 .. totalDays
    const futDem: number[] = [];
    for (let d = 1; d <= scenario.totalDays; d++) {
      futDem.push(sampleDailyDemand(sku, d, rng));
    }
    futureDemand[sku.id] = futDem;

    // 4. Pre-sample lead times for every possible order day (0..totalDays)
    // This guarantees Section 11.5: player decisions do NOT alter the underlying exogenous sequence.
    const ltMap: Record<number, number> = {};
    const expMap: Record<number, number> = {};
    for (let d = 0; d <= scenario.totalDays; d++) {
      ltMap[d] = sampleLeadTime(sku, d, rng);
      expMap[d] = rng.next() < 0.65 ? 2 : 1; // expedite reduces lead time by 1 or 2 days (min 2 days total)
    }
    futureLeadTimeByOrderDay[sku.id] = ltMap;
    futureExpediteReductionByOrderDay[sku.id] = expMap;
  }

  return {
    demandHistory,
    supplierHistory,
    futureDemand,
    futureLeadTimeByOrderDay,
    futureExpediteReductionByOrderDay,
  };
}
