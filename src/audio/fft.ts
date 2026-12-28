const windowCache = new Map<string, Float32Array>();

export function hammingWindow(n: number): Float32Array {
  const key = `hamming:${n}`;
  const cached = windowCache.get(key);
  if (cached) return cached;
  const w = new Float32Array(n);
  if (n <= 1) {
    if (n === 1) w[0] = 1;
    return w;
  }
  const denom = n - 1;
  for (let i = 0; i < n; i++) {
    w[i] = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / denom);
  }
  windowCache.set(key, w);
  return w;
}

export function hannWindow(n: number): Float32Array {
  const key = `hann:${n}`;
  const cached = windowCache.get(key);
  if (cached) return cached;
  const w = new Float32Array(n);
  if (n <= 1) {
    if (n === 1) w[0] = 1;
    return w;
  }
  const denom = n - 1;
  for (let i = 0; i < n; i++) {
    w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
  }
  windowCache.set(key, w);
  return w;
}

/**
 * In-place iterative radix-2 Cooley-Tukey FFT.
 * `re` and `im` lengths must be equal and a power of 2.
 */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (n <= 1) return;

  // Bit-reversal permutation
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wLenRe = Math.cos(angle);
    const wLenIm = Math.sin(angle);

    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < half; k++) {
        const uIdx = i + k;
        const vIdx = uIdx + half;
        const vr = re[vIdx] * wRe - im[vIdx] * wIm;
        const vi = re[vIdx] * wIm + im[vIdx] * wRe;
        re[vIdx] = re[uIdx] - vr;
        im[vIdx] = im[uIdx] - vi;
        re[uIdx] += vr;
        im[uIdx] += vi;
        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }
}

export function ifft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (n <= 1) return;
  for (let i = 0; i < n; i++) {
    im[i] = -im[i];
  }
  fft(re, im);
  const invN = 1 / n;
  for (let i = 0; i < n; i++) {
    re[i] *= invN;
    im[i] = -im[i] * invN;
  }
}

export interface SpectrumResult {
  mag: Float32Array;
  power: Float32Array;
  db: Float32Array;
  re: Float64Array;
  im: Float64Array;
}

export function magnitudeSpectrum(
  samples: Float32Array,
  fftSize: number,
  windowFn: (n: number) => Float32Array = hannWindow,
): SpectrumResult {
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  const copyLen = Math.min(samples.length, fftSize);
  const win = windowFn(copyLen);

  for (let i = 0; i < copyLen; i++) {
    const s = samples[i];
    re[i] = Number.isFinite(s) ? s * win[i] : 0;
  }

  fft(re, im);

  const bins = (fftSize >> 1) + 1;
  const mag = new Float32Array(bins);
  const power = new Float32Array(bins);
  const db = new Float32Array(bins);

  for (let k = 0; k < bins; k++) {
    const p = re[k] * re[k] + im[k] * im[k];
    const m = Math.sqrt(p);
    power[k] = p;
    mag[k] = m;
    db[k] = 10 * Math.log10(Math.max(p, 1e-12));
  }

  return { mag, power, db, re, im };
}
