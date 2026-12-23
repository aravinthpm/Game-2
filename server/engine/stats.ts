import type {
  DemandRecord,
  DemandStats,
  SupplierDeliveryRecord,
  SupplierStats,
} from './types.js';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function computeDemandStats(records: DemandRecord[]): DemandStats {
  if (records.length === 0) {
    return {
      average: 0,
      median: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      zeroPercent: 0,
      recentMovingAvg: 0,
    };
  }

  const values = records.map((r) => r.quantity);
  const n = values.length;
  const sum = values.reduce((a, b) => a + b, 0);
  const avg = sum / n;
  const variance = values.reduce((acc, v) => acc + (v - avg) ** 2, 0) / n;
  const sorted = [...values].sort((a, b) => a - b);
  const zeroCount = values.filter((v) => v === 0).length;
  const recentSlice = values.slice(-14);
  const recentAvg =
    recentSlice.reduce((a, b) => a + b, 0) / Math.max(1, recentSlice.length);

  return {
    average: round2(avg),
    median: round2(quantile(sorted, 0.5)),
    stdDev: round2(Math.sqrt(variance)),
    min: sorted[0],
    max: sorted[n - 1],
    zeroPercent: round2((zeroCount / n) * 100),
    recentMovingAvg: round2(recentAvg),
  };
}

export function computeSupplierStats(
  records: SupplierDeliveryRecord[]
): SupplierStats {
  if (records.length === 0) {
    return {
      averageLeadTime: 0,
      medianLeadTime: 0,
      stdDevLeadTime: 0,
      minLeadTime: 0,
      maxLeadTime: 0,
      p90LeadTime: 0,
      onTimePercent: 0,
      avgDelayWhenLate: 0,
    };
  }

  const lts = records.map((r) => r.actualLeadTime);
  const n = lts.length;
  const avg = lts.reduce((a, b) => a + b, 0) / n;
  const variance = lts.reduce((acc, v) => acc + (v - avg) ** 2, 0) / n;
  const sorted = [...lts].sort((a, b) => a - b);
  const onTimeCount = records.filter((r) => r.onTime).length;
  const lateRecords = records.filter((r) => !r.onTime);
  const avgDelay =
    lateRecords.length > 0
      ? lateRecords.reduce((a, r) => a + r.delayDays, 0) / lateRecords.length
      : 0;

  return {
    averageLeadTime: round2(avg),
    medianLeadTime: round2(quantile(sorted, 0.5)),
    stdDevLeadTime: round2(Math.sqrt(variance)),
    minLeadTime: sorted[0],
    maxLeadTime: sorted[n - 1],
    p90LeadTime: round2(quantile(sorted, 0.9)),
    onTimePercent: round2((onTimeCount / n) * 100),
    avgDelayWhenLate: round2(avgDelay),
  };
}
