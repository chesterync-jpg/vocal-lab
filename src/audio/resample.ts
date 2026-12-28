const firCache = new Map<string, Float32Array>();

function buildLowPassFir(taps: number, normalizedCutoff: number): Float32Array {
  const key = `${taps}:${normalizedCutoff.toFixed(5)}`;
  const cached = firCache.get(key);
  if (cached) return cached;

  const h = new Float32Array(taps);
  const mid = (taps - 1) / 2;
  let sum = 0;

  for (let n = 0; n < taps; n++) {
    const x = n - mid;
    const sinc =
      Math.abs(x) < 1e-8
        ? 2 * normalizedCutoff
        : Math.sin(2 * Math.PI * normalizedCutoff * x) / (Math.PI * x);
    // Blackman window for strong stopband attenuation before decimation
    const w =
      0.42 -
      0.5 * Math.cos((2 * Math.PI * n) / (taps - 1)) +
      0.08 * Math.cos((4 * Math.PI * n) / (taps - 1));
    h[n] = sinc * w;
    sum += h[n];
  }

  if (sum > 0) {
    for (let n = 0; n < taps; n++) {
      h[n] /= sum;
    }
  }

  firCache.set(key, h);
  return h;
}

export const TARGET_LPC_SAMPLE_RATE = 11025;

/**
 * Anti-aliased downsampler converting native microphone PCM (e.g., 44.1 / 48 kHz)
 * to 11.025 kHz for stable LPC formant tracking.
 */
export function downsampleTo11025(
  samples: Float32Array,
  srcRate: number,
  targetRate = TARGET_LPC_SAMPLE_RATE,
): Float32Array {
  if (samples.length === 0) return new Float32Array(0);
  if (!Number.isFinite(srcRate) || srcRate <= targetRate + 175) {
    const out = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      out[i] = Number.isFinite(samples[i]) ? samples[i] : 0;
    }
    return out;
  }

  const taps = 31;
  const half = (taps - 1) >> 1;
  const cutoff = Math.min(0.45, 4800 / srcRate);
  const fir = buildLowPassFir(taps, cutoff);

  const filtered = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    let acc = 0;
    for (let k = 0; k < taps; k++) {
      const idx = i + k - half;
      if (idx >= 0 && idx < samples.length) {
        const s = samples[idx];
        if (Number.isFinite(s)) acc += s * fir[k];
      }
    }
    filtered[i] = acc;
  }

  const ratio = srcRate / targetRate;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLen);

  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(filtered.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = filtered[i0] + (filtered[i1] - filtered[i0]) * frac;
  }

  return out;
}

/**
 * First-order pre-emphasis filter: y[n] = x[n] - alpha * x[n-1]
 * Boosts higher formants relative to the -6 dB/oct glottal spectral tilt.
 */
export function preEmphasis(samples: Float32Array, alpha = 0.97): Float32Array {
  const out = new Float32Array(samples.length);
  if (samples.length === 0) return out;
  out[0] = Number.isFinite(samples[0]) ? samples[0] : 0;
  for (let i = 1; i < samples.length; i++) {
    const cur = Number.isFinite(samples[i]) ? samples[i] : 0;
    const prev = Number.isFinite(samples[i - 1]) ? samples[i - 1] : 0;
    out[i] = cur - alpha * prev;
  }
  return out;
}
