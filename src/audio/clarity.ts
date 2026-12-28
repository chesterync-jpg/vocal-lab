import { clamp, type CalibrationProfile, type ClarityZone } from '../types/vocal';
import { hannWindow, ifft, magnitudeSpectrum } from './fft';

export interface SpectralMetricsResult {
  rms: number;
  dbFs: number;
  spectralFlux: number;
  ringRatioDb: number;
  cpps: number;
  h1MinusH2: number;
  normMag: Float32Array;
}

function bandEnergy(
  power: Float32Array,
  sampleRate: number,
  fftSize: number,
  loHz: number,
  hiHz: number,
): number {
  const hzPerBin = sampleRate / fftSize;
  const maxBin = power.length - 1;
  const kStart = Math.max(1, Math.floor(loHz / hzPerBin));
  const kEnd = Math.min(maxBin, Math.ceil(hiHz / hzPerBin));
  let sum = 0;
  for (let k = kStart; k <= kEnd; k++) {
    sum += power[k];
  }
  return sum;
}

function harmonicPeakDb(
  db: Float32Array,
  sampleRate: number,
  fftSize: number,
  targetHz: number,
): number | null {
  const hzPerBin = sampleRate / fftSize;
  const kLo = Math.max(1, Math.floor((targetHz * 0.85) / hzPerBin));
  const kHi = Math.min(db.length - 1, Math.ceil((targetHz * 1.15) / hzPerBin));
  if (kHi < kLo) return null;
  let best = -Infinity;
  for (let k = kLo; k <= kHi; k++) {
    if (db[k] > best) best = db[k];
  }
  return Number.isFinite(best) ? best : null;
}

/**
 * Computes full-bandwidth acoustic metrics before downsampling:
 * RMS/dBFS, spectral flux, 2–4 kHz oral ring ratio, smoothed cepstral peak
 * prominence (CPPS), and H1−H2 spectral tilt.
 */
export function computeSpectralMetrics(
  fullBandFrame: Float32Array,
  sampleRate: number,
  prevNormMag: Float32Array | null,
  f0: number | null,
  cepstrumHistory: Float32Array[],
  fftSize = 2048,
): SpectralMetricsResult {
  const n = fullBandFrame.length;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const s = Number.isFinite(fullBandFrame[i]) ? fullBandFrame[i] : 0;
    sumSq += s * s;
  }
  const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
  const dbFs = 20 * Math.log10(Math.max(rms, 1e-6));

  const spec = magnitudeSpectrum(fullBandFrame, fftSize, hannWindow);
  const bins = spec.mag.length;

  // Normalized magnitude for half-wave rectified spectral flux
  let magSum = 0;
  for (let k = 1; k < bins; k++) {
    magSum += spec.mag[k];
  }
  const normMag = new Float32Array(bins);
  let spectralFlux = 0;
  const invMag = magSum > 1e-9 ? 1 / magSum : 0;

  for (let k = 1; k < bins; k++) {
    const cur = spec.mag[k] * invMag;
    normMag[k] = cur;
    if (prevNormMag && prevNormMag.length === bins) {
      const diff = cur - prevNormMag[k];
      if (diff > 0) spectralFlux += diff;
    }
  }

  // 2–4 kHz vs 100–1000 Hz oral ring ratio (dB)
  const lowEnergy = bandEnergy(spec.power, sampleRate, fftSize, 100, 1000);
  const ringEnergy = bandEnergy(spec.power, sampleRate, fftSize, 2000, 4000);
  const ringRatioDb = clamp(
    10 * Math.log10(Math.max(ringEnergy, 1e-12) / Math.max(lowEnergy, 1e-12)),
    -45,
    25,
  );

  // Real cepstrum of log-power spectrum for CPPS
  const cRe = new Float64Array(fftSize);
  const cIm = new Float64Array(fftSize);
  for (let k = 0; k < bins; k++) {
    const val = Math.log(Math.max(spec.power[k], 1e-12));
    cRe[k] = val;
    if (k > 0 && k < bins - 1) {
      cRe[fftSize - k] = val;
    }
  }
  ifft(cRe, cIm);

  const halfFft = fftSize >> 1;
  const cep = new Float32Array(halfFft);
  for (let q = 0; q < halfFft; q++) {
    cep[q] = Math.abs(cRe[q]) * 20;
  }

  cepstrumHistory.push(cep);
  if (cepstrumHistory.length > 5) cepstrumHistory.shift();

  // Temporal smoothing across up to 5 recent frames
  const tempSmoothed = new Float32Array(halfFft);
  const hLen = cepstrumHistory.length;
  for (let q = 0; q < halfFft; q++) {
    let acc = 0;
    for (let h = 0; h < hLen; h++) {
      acc += cepstrumHistory[h][q];
    }
    tempSmoothed[q] = acc / hLen;
  }

  // Quefrency boxcar smoothing (5 bins)
  const qSmoothed = new Float32Array(halfFft);
  for (let q = 0; q < halfFft; q++) {
    const q0 = Math.max(0, q - 2);
    const q1 = Math.min(halfFft - 1, q + 2);
    let acc = 0;
    for (let k = q0; k <= q1; k++) acc += tempSmoothed[k];
    qSmoothed[q] = acc / (q1 - q0 + 1);
  }

  // Search pitch quefrencies between 60 Hz and 600 Hz
  const qMin = Math.max(4, Math.floor(sampleRate / 600));
  const qMax = Math.min(halfFft - 1, Math.ceil(sampleRate / 60));
  let cpps = 0;

  if (qMax > qMin + 4 && rms > 1e-4) {
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumXY = 0;
    const count = qMax - qMin + 1;

    let peakVal = -Infinity;
    let peakQ = qMin;

    for (let q = qMin; q <= qMax; q++) {
      const y = qSmoothed[q];
      sumX += q;
      sumY += y;
      sumXX += q * q;
      sumXY += q * y;
      if (y > peakVal) {
        peakVal = y;
        peakQ = q;
      }
    }

    const denom = count * sumXX - sumX * sumX;
    const slope = Math.abs(denom) > 1e-12 ? (count * sumXY - sumX * sumY) / denom : 0;
    const intercept = (sumY - slope * sumX) / count;
    const baseline = slope * peakQ + intercept;
    cpps = clamp(peakVal - baseline, 0, 35);
  }

  // H1 − H2 spectral tilt around F0 (proxy for glottal open quotient: breathy > clear > pressed)
  let h1MinusH2 = 0;
  if (f0 !== null && f0 >= 65 && f0 * 2 < sampleRate * 0.45) {
    const h1 = harmonicPeakDb(spec.db, sampleRate, fftSize, f0);
    const h2 = harmonicPeakDb(spec.db, sampleRate, fftSize, f0 * 2);
    if (h1 !== null && h2 !== null) {
      h1MinusH2 = clamp(h1 - h2, -25, 25);
    }
  }

  return {
    rms: Number.isFinite(rms) ? rms : 0,
    dbFs: clamp(dbFs, -96, 6),
    spectralFlux: clamp(spectralFlux, 0, 2),
    ringRatioDb,
    cpps,
    h1MinusH2,
    normMag,
  };
}

/**
 * Combines CPPS (Breathy -> Clear) with H1−H2 spectral tilt and ΔDf larynx
 * drift (Clear -> Pressed) into a single intuitive clarity axis [-1..+1].
 */
export function computeClarityComposite(
  cpps: number,
  h1MinusH2: number,
  dfDelta: number | null,
  profile: Pick<CalibrationProfile, 'baselineCpps' | 'baselineH1H2'>,
): { clarityAxis: number; clarityZone: ClarityZone } {
  const baseCpps = profile.baselineCpps > 1 ? profile.baselineCpps : 8.5;
  const baseTilt = Number.isFinite(profile.baselineH1H2) ? profile.baselineH1H2 : 2.5;
  const safeDfDelta = dfDelta !== null && Number.isFinite(dfDelta) ? dfDelta : 0;

  // Low CPPS pulls strongly toward breathy (-1)
  const breathyFromCpps = clamp((baseCpps - cpps) / Math.max(3.5, baseCpps * 0.55), 0, 1);
  // Excessively high H1−H2 (steep tilt) also indicates breathy open quotient
  const breathyFromTilt = clamp((h1MinusH2 - (baseTilt + 5)) / 8, 0, 1);
  const breathyScore = Math.max(breathyFromCpps, breathyFromTilt * 0.85);

  // Pressed phonation: healthy CPPS alongside flat/negative H1−H2 and rising larynx (ΔDf > 0)
  const cppsAdequate = cpps >= baseCpps * 0.65 ? 1 : clamp(cpps / (baseCpps * 0.65), 0, 1);
  const pressedFromTilt = clamp((baseTilt - 2.5 - h1MinusH2) / 7, 0, 1);
  const pressedFromLarynx = clamp((safeDfDelta - 25) / 75, 0, 1);
  const pressedScore = cppsAdequate * clamp(pressedFromTilt * 0.65 + pressedFromLarynx * 0.55, 0, 1);

  const rawAxis = pressedScore - breathyScore;
  const clarityAxis = clamp(rawAxis, -1, 1);

  let clarityZone: ClarityZone = 'clear';
  if (clarityAxis <= -0.32) clarityZone = 'breathy';
  else if (clarityAxis >= 0.34) clarityZone = 'pressed';

  return { clarityAxis, clarityZone };
}

export function computeRingScore(
  ringRatioDb: number,
  profile: Pick<CalibrationProfile, 'baselineRingRatioDb' | 'brightRingRatioDb'>,
): number {
  const low = profile.baselineRingRatioDb - 8;
  const high = Math.max(low + 6, profile.brightRingRatioDb + 3);
  return clamp(((ringRatioDb - low) / (high - low)) * 100, 0, 100);
}
