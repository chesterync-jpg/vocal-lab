export interface YinResult {
  f0: number | null;
  voicingProb: number;
}

/**
 * YIN fundamental frequency estimator with cumulative mean normalized difference
 * and parabolic interpolation. Uses >= 512 samples at 11.025 kHz (~46 ms) so
 * low voices down to ~65 Hz contain multiple pitch periods.
 */
export function estimatePitchYIN(
  frame11k: Float32Array,
  sampleRate = 11025,
  minF0 = 65,
  maxF0 = 850,
  threshold = 0.12,
): YinResult {
  const n = frame11k.length;
  if (n < 128 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return { f0: null, voicingProb: 0 };
  }

  // Reject near-silent frames immediately
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const s = Number.isFinite(frame11k[i]) ? frame11k[i] : 0;
    energy += s * s;
  }
  const rms = Math.sqrt(energy / n);
  if (rms < 1e-4) {
    return { f0: null, voicingProb: 0 };
  }

  const minTau = Math.max(2, Math.floor(sampleRate / maxF0));
  const maxTauLimit = Math.floor(n / 2) - 1;
  const maxTau = Math.min(maxTauLimit, Math.ceil(sampleRate / minF0));
  if (maxTau <= minTau + 2) {
    return { f0: null, voicingProb: 0 };
  }

  const windowLen = n - maxTau;
  const diff = new Float64Array(maxTau + 1);
  const cmnd = new Float64Array(maxTau + 1);
  cmnd[0] = 1;

  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < windowLen; i++) {
      const a = frame11k[i];
      const b = frame11k[i + tau];
      const d = a - b;
      sum += d * d;
    }
    diff[tau] = sum;
  }

  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmnd[tau] = runningSum > 1e-12 ? (diff[tau] * tau) / runningSum : 1;
  }

  // First local minimum below threshold
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= maxTau && cmnd[tau + 1] < cmnd[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback to global minimum within pitch range
  if (tauEstimate === -1) {
    let bestTau = minTau;
    let bestVal = cmnd[minTau];
    for (let tau = minTau + 1; tau <= maxTau; tau++) {
      if (cmnd[tau] < bestVal) {
        bestVal = cmnd[tau];
        bestTau = tau;
      }
    }
    tauEstimate = bestTau;
  }

  const minCmnd = cmnd[tauEstimate];
  const voicingProb = Math.max(0, Math.min(1, 1 - minCmnd));

  // Parabolic interpolation around tauEstimate
  let betterTau = tauEstimate;
  if (tauEstimate > minTau && tauEstimate < maxTau) {
    const s0 = cmnd[tauEstimate - 1];
    const s1 = cmnd[tauEstimate];
    const s2 = cmnd[tauEstimate + 1];
    const denom = 2 * (s0 - 2 * s1 + s2);
    if (Math.abs(denom) > 1e-12) {
      const delta = (s0 - s2) / denom;
      if (Number.isFinite(delta) && Math.abs(delta) < 1) {
        betterTau = tauEstimate + delta;
      }
    }
  }

  const f0 = sampleRate / betterTau;
  if (!Number.isFinite(f0) || f0 < minF0 * 0.9 || f0 > maxF0 * 1.1) {
    return { f0: null, voicingProb: 0 };
  }

  if (voicingProb < 0.52) {
    return { f0: null, voicingProb };
  }

  return { f0, voicingProb };
}
