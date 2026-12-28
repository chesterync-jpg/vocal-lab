export interface SynthVowelOptions {
  f0: number;
  formants: Array<{ freq: number; bw: number }>;
  durationSec?: number;
  sampleRate?: number;
  amplitude?: number;
  aspirationNoise?: number;
  /** Optional extra boost in 2–4 kHz (simulating forward oral ring) */
  ringBoostDb?: number;
  /** Spectral tilt factor: higher = softer higher harmonics (breathy), lower = flatter (pressed) */
  tilt?: number;
  seed?: number;
}

/** Deterministic PRNG (Mulberry32) so tests never flake */
function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a realistic synthetic voiced vowel at 48 kHz using a Rosenberg-style
 * glottal pulse train passed through a cascade of 2-pole vocal-tract resonators.
 */
export function synthesizeVowel(opts: SynthVowelOptions): Float32Array {
  const sampleRate = opts.sampleRate ?? 48000;
  const durationSec = opts.durationSec ?? 0.35;
  const n = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(n);
  const rng = makeRng(opts.seed ?? 1337);
  const tilt = opts.tilt ?? 0.88;
  const noiseLevel = opts.aspirationNoise ?? 0.005;

  // Glottal excitation: differentiated pulse + optional breathy aspiration noise
  const periodSamples = sampleRate / opts.f0;
  const openFrac = tilt > 0.9 ? 0.65 : tilt < 0.72 ? 0.32 : 0.45;
  let prevGlottal = 0;

  for (let i = 0; i < n; i++) {
    const phase = (i % periodSamples) / periodSamples;
    let g = 0;
    if (phase < openFrac * 0.7) {
      const p = phase / (openFrac * 0.7);
      g = 0.5 * (1 - Math.cos(Math.PI * p));
    } else if (phase < openFrac) {
      const p = (phase - openFrac * 0.7) / (openFrac * 0.3);
      g = Math.cos((Math.PI * p) / 2);
    }
    const diff = g - prevGlottal * tilt;
    prevGlottal = g;
    const white = rng() * 2 - 1;
    out[i] = diff + white * noiseLevel;
  }

  // Cascade 2-pole digital resonators for each formant
  for (const fm of opts.formants) {
    const r = Math.exp((-Math.PI * fm.bw) / sampleRate);
    const omega = (2 * Math.PI * fm.freq) / sampleRate;
    const a1 = -2 * r * Math.cos(omega);
    const a2 = r * r;
    const gain = 1 - r;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < n; i++) {
      const y = gain * out[i] - a1 * y1 - a2 * y2;
      y2 = y1;
      y1 = y;
      out[i] = y;
    }
  }

  // Optional 2.8 kHz oral ring boost (parallel resonator)
  if (opts.ringBoostDb && opts.ringBoostDb > 0) {
    const linearBoost = Math.pow(10, opts.ringBoostDb / 20) - 1;
    const r = Math.exp((-Math.PI * 220) / sampleRate);
    const omega = (2 * Math.PI * 2850) / sampleRate;
    const a1 = -2 * r * Math.cos(omega);
    const a2 = r * r;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < n; i++) {
      const y = (1 - r) * out[i] - a1 * y1 - a2 * y2;
      y2 = y1;
      y1 = y;
      out[i] += y * linearBoost * 0.7;
    }
  }

  // Peak normalize safely
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  const amp = opts.amplitude ?? 0.35;
  const scale = peak > 1e-9 ? amp / peak : 0;
  for (let i = 0; i < n; i++) {
    out[i] *= scale;
  }
  return out;
}

export function synthesizeNoise(
  durationSec = 0.25,
  sampleRate = 48000,
  amplitude = 0.25,
  seed = 99,
): Float32Array {
  const n = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(n);
  const rng = makeRng(seed);
  // High-pass noise simulating unvoiced fricative /s/
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const w = (rng() * 2 - 1) * amplitude;
    out[i] = w - 0.85 * prev;
    prev = w;
  }
  return out;
}
