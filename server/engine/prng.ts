/**
 * Deterministic 32-bit FNV-1a string hash -> unsigned 32-bit integer seed.
 */
export function hashSeedCode(seedCode: string): number {
  const normalized = seedCode.trim() || 'LTR-2026-ALPHA';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic Seeded PRNG (Mulberry32) + statistical samplers.
 * Ensures identical scenario seeds produce identical exogenous demand and lead-time sequences.
 */
export class SeededPRNG {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
    if (this.state === 0) this.state = 0x6d2b79f5;
  }

  /** Returns a uniform float in [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform integer in [min, max] inclusive */
  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  /** Standard normal N(0, 1) via Box-Muller transform */
  nextNormal(mean = 0, stdDev = 1): number {
    const u1 = Math.max(1e-12, this.next());
    const u2 = this.next();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return mean + z0 * stdDev;
  }

  /** Clamped rounded normal integer */
  nextClampedInt(mean: number, stdDev: number, min: number, max: number): number {
    const val = Math.round(this.nextNormal(mean, stdDev));
    return Math.max(min, Math.min(max, val));
  }
}
