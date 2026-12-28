import { clamp, type VoicePresetId } from '../types/vocal';

export interface ComplexRoot {
  re: number;
  im: number;
}

export interface FormantsResult {
  f1: number | null;
  f2: number | null;
  f3: number | null;
  f4: number | null;
  candidates: Array<{ freq: number; bw: number }>;
}

/**
 * Burg's maximum-entropy LPC algorithm returning `[1, a1, ..., a_order]`
 * for A(z) = 1 + sum_{k=1}^order a_k z^{-k}.
 */
export function burgLPC(windowedFrame: Float32Array, order: number): Float64Array {
  const n = windowedFrame.length;
  const a = new Float64Array(order + 1);
  a[0] = 1;
  if (n <= order + 1) return a;

  const f = new Float64Array(n);
  const b = new Float64Array(n);
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const v = Number.isFinite(windowedFrame[i]) ? windowedFrame[i] : 0;
    f[i] = v;
    b[i] = v;
    energy += v * v;
  }

  if (energy < 1e-10) return a;

  const aPrev = new Float64Array(order + 1);

  for (let m = 1; m <= order; m++) {
    let num = 0;
    let den = 0;
    for (let i = m; i < n; i++) {
      num += f[i] * b[i - 1];
      den += f[i] * f[i] + b[i - 1] * b[i - 1];
    }

    if (den < 1e-12) break;

    let km = (-2 * num) / den;
    if (!Number.isFinite(km)) break;
    // Clamp reflection coefficient inside unit circle for guaranteed stability
    km = Math.max(-0.9999, Math.min(0.9999, km));

    for (let i = 1; i < m; i++) {
      aPrev[i] = a[i];
    }

    a[m] = km;
    for (let i = 1; i < m; i++) {
      a[i] = aPrev[i] + km * aPrev[m - i];
    }

    // Update forward/backward prediction errors in reverse order
    for (let i = n - 1; i >= m; i--) {
      const fi = f[i];
      const biPrev = b[i - 1];
      f[i] = fi + km * biPrev;
      b[i] = biPrev + km * fi;
    }
  }

  return a;
}

/**
 * Finds all roots of monic polynomial z^p + coeffs[1]*z^(p-1) + ... + coeffs[p]
 * via Durand-Kerner simultaneous iteration.
 */
export function findPolynomialRootsDurandKerner(
  coeffs: Float64Array,
  maxIter = 90,
): ComplexRoot[] {
  const degree = coeffs.length - 1;
  if (degree <= 0) return [];

  const roots: ComplexRoot[] = new Array(degree);
  for (let k = 0; k < degree; k++) {
    const angle = (2 * Math.PI * k) / degree + 0.137;
    roots[k] = {
      re: 0.85 * Math.cos(angle),
      im: 0.85 * Math.sin(angle),
    };
  }

  for (let iter = 0; iter < maxIter; iter++) {
    let maxStep = 0;

    for (let i = 0; i < degree; i++) {
      const zr = roots[i].re;
      const zi = roots[i].im;

      // Horner evaluation of monic polynomial P(z)
      let pr = 1;
      let pi = 0;
      for (let c = 1; c <= degree; c++) {
        const nextR = pr * zr - pi * zi + coeffs[c];
        const nextI = pr * zi + pi * zr;
        pr = nextR;
        pi = nextI;
      }

      // Product of (z_i - z_j) for j != i
      let dr = 1;
      let di = 0;
      let skip = false;
      for (let j = 0; j < degree; j++) {
        if (i === j) continue;
        const diffR = zr - roots[j].re;
        const diffI = zi - roots[j].im;
        const nr = dr * diffR - di * diffI;
        const ni = dr * diffI + di * diffR;
        dr = nr;
        di = ni;
      }

      const denom = dr * dr + di * di;
      if (denom < 1e-24 || !Number.isFinite(denom)) {
        skip = true;
      }
      if (skip) continue;

      const stepR = (pr * dr + pi * di) / denom;
      const stepI = (pi * dr - pr * di) / denom;
      if (!Number.isFinite(stepR) || !Number.isFinite(stepI)) continue;

      roots[i].re = zr - stepR;
      roots[i].im = zi - stepI;

      const stepMag = Math.hypot(stepR, stepI);
      if (stepMag > maxStep) maxStep = stepMag;
    }

    if (maxStep < 1e-7) break;
  }

  return roots;
}

const PRESET_BOUNDS: Record<
  VoicePresetId,
  { f1Min: number; f1Max: number; f2Min: number; f2Max: number; f3Min: number; f3Max: number; f4Min: number; f4Max: number }
> = {
  low: {
    f1Min: 180,
    f1Max: 920,
    f2Min: 600,
    f2Max: 2550,
    f3Min: 1450,
    f3Max: 3400,
    f4Min: 2700,
    f4Max: 4600,
  },
  mid: {
    f1Min: 200,
    f1Max: 1050,
    f2Min: 680,
    f2Max: 2800,
    f3Min: 1480,
    f3Max: 3650,
    f4Min: 2900,
    f4Max: 4750,
  },
  high: {
    f1Min: 220,
    f1Max: 1180,
    f2Min: 760,
    f2Max: 3100,
    f3Min: 1550,
    f3Max: 3950,
    f4Min: 3100,
    f4Max: 4900,
  },
};

/**
 * Extracts F1-F4 candidates using Burg LPC + Durand-Kerner root finding.
 * Explicitly permits lowered F3 (down to 1450 Hz) so American English
 * r-colored vowels (/ɜ˞/, /ɚ/) are preserved rather than filtered out.
 */
export function extractFormants(
  windowedPreEmph11k: Float32Array,
  order: 10 | 12 = 12,
  sampleRate = 11025,
  preset: VoicePresetId = 'mid',
): FormantsResult {
  const coeffs = burgLPC(windowedPreEmph11k, order);
  const roots = findPolynomialRootsDurandKerner(coeffs);
  const candidates: Array<{ freq: number; bw: number }> = [];

  for (const r of roots) {
    // Keep strictly upper-half-plane complex roots (conjugate pairs represent resonances)
    if (r.im <= 1e-4) continue;
    const radius = Math.hypot(r.re, r.im);
    if (!Number.isFinite(radius) || radius <= 0.05 || radius >= 0.99999) continue;

    const freq = (Math.atan2(r.im, r.re) * sampleRate) / (2 * Math.PI);
    const bw = (-Math.log(radius) * sampleRate) / Math.PI;

    if (
      Number.isFinite(freq) &&
      Number.isFinite(bw) &&
      bw >= 10 &&
      bw <= 600 &&
      freq >= 180 &&
      freq <= 4900
    ) {
      candidates.push({ freq, bw });
    }
  }

  candidates.sort((a, b) => a.freq - b.freq);
  const bounds = PRESET_BOUNDS[preset];

  let f1: number | null = null;
  let f2: number | null = null;
  let f3: number | null = null;
  let f4: number | null = null;

  let idx = 0;
  for (; idx < candidates.length; idx++) {
    const f = candidates[idx].freq;
    if (f >= bounds.f1Min && f <= bounds.f1Max) {
      f1 = f;
      idx++;
      break;
    }
  }

  for (; idx < candidates.length; idx++) {
    const f = candidates[idx].freq;
    const minSep = f1 !== null ? f1 + 170 : bounds.f2Min;
    if (f >= Math.max(bounds.f2Min, minSep) && f <= bounds.f2Max) {
      f2 = f;
      idx++;
      break;
    }
  }

  for (; idx < candidates.length; idx++) {
    const f = candidates[idx].freq;
    // Allow F3 down to 1450 Hz and within 160 Hz of F2 for American English /ɜ˞/
    const minSep = f2 !== null ? f2 + 160 : bounds.f3Min;
    if (f >= Math.max(bounds.f3Min, minSep) && f <= bounds.f3Max) {
      f3 = f;
      idx++;
      break;
    }
  }

  for (; idx < candidates.length; idx++) {
    const f = candidates[idx].freq;
    const minSep = f3 !== null ? f3 + 220 : bounds.f4Min;
    if (f >= Math.max(bounds.f4Min, minSep) && f <= bounds.f4Max) {
      f4 = f;
      break;
    }
  }

  return { f1, f2, f3, f4, candidates };
}

/**
 * Computes vocal-tract Formant Dispersion:
 * Df = ((F4 - F3) + (F3 - F2) + (F2 - F1)) / 3
 */
export function computeFormantDispersion(
  f1: number | null,
  f2: number | null,
  f3: number | null,
  f4: number | null,
): number | null {
  if (f1 === null || f2 === null || f3 === null) return null;
  if (f4 !== null && f4 > f3) {
    const df = ((f4 - f3) + (f3 - f2) + (f2 - f1)) / 3;
    return Number.isFinite(df) && df > 200 && df < 2000 ? df : null;
  }
  const dfApprox = (f3 - f1) / 2;
  return Number.isFinite(dfApprox) && dfApprox > 200 && dfApprox < 2000
    ? dfApprox
    : null;
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * 5-frame median filter + EMA smoother for F1-F4 with automatic reset on
 * unvoiced pauses (>180 ms).
 */
export class FormantTracker {
  private readonly windowSize = 5;
  private readonly emaAlpha: number;
  private history: Array<Array<number>> = [[], [], [], []];
  private smoothed: Array<number | null> = [null, null, null, null];
  private lastVoicedMs = -Infinity;

  constructor(emaAlpha = 0.35) {
    this.emaAlpha = clamp(emaAlpha, 0.05, 1);
  }

  reset(): void {
    this.history = [[], [], [], []];
    this.smoothed = [null, null, null, null];
    this.lastVoicedMs = -Infinity;
  }

  update(
    raw: FormantsResult,
    timestampMs: number,
    isVoiced: boolean,
  ): { f1: number | null; f2: number | null; f3: number | null; f4: number | null } {
    if (!isVoiced) {
      if (timestampMs - this.lastVoicedMs > 180) {
        this.reset();
      }
      return {
        f1: this.smoothed[0],
        f2: this.smoothed[1],
        f3: this.smoothed[2],
        f4: this.smoothed[3],
      };
    }

    this.lastVoicedMs = timestampMs;
    const vals = [raw.f1, raw.f2, raw.f3, raw.f4];

    for (let i = 0; i < 4; i++) {
      const v = vals[i];
      if (v === null || !Number.isFinite(v)) continue;
      const buf = this.history[i];
      buf.push(v);
      if (buf.length > this.windowSize) buf.shift();
      const med = medianOf(buf);
      const prev = this.smoothed[i];
      this.smoothed[i] =
        prev === null ? med : prev + this.emaAlpha * (med - prev);
    }

    return {
      f1: this.smoothed[0],
      f2: this.smoothed[1],
      f3: this.smoothed[2],
      f4: this.smoothed[3],
    };
  }
}
