import {
  type CalibrationProfile,
  type CoachingCue,
  type FrameMetrics,
  type IpaVowelId,
  type TakeSummary,
  type TrainingMode,
  type VoicedPoint,
} from '../types/vocal';

/**
 * Evaluates multimodal coaching cues using strict non-clinical wording
 * ("Estimated Tension Risk") across all three training modes.
 */
export function evaluateCoachingCue(
  mode: TrainingMode,
  frame: FrameMetrics | null,
  profile: CalibrationProfile,
): CoachingCue {
  if (!frame || !frame.isVoiced) {
    if (frame?.video?.distanceWarning === 'too_close') {
      return {
        severity: 'caution',
        title: 'Too close to mic',
        detail: 'Step back ~20% to prevent bass boost from skewing depth.',
        badge: 'Distance',
      };
    }
    if (frame?.video?.distanceWarning === 'too_far') {
      return {
        severity: 'caution',
        title: 'Too far from mic',
        detail: 'Move closer to your calibrated framing for reliable tracking.',
        badge: 'Distance',
      };
    }
    return {
      severity: 'neutral',
      title: 'Listening for steady voice',
      detail: 'Speak a word, short phrase, or sustained vowel to visualize placement.',
      badge: 'Ready',
    };
  }

  const video = frame.video;
  const dfDelta = frame.dfDelta ?? 0;

  if (video?.distanceWarning === 'too_close') {
    return {
      severity: 'caution',
      title: 'Too close to mic',
      detail: 'Bass proximity effect may fake deeper placement — back up slightly.',
      badge: 'Distance',
    };
  }

  if (mode === 'deep') {
    const lipPuckered =
      video !== null && video.faceDetected && video.mouthPuckerDelta >= 0.22;

    if (dfDelta <= -18 && lipPuckered) {
      return {
        severity: 'caution',
        title: 'Check lip rounding',
        detail:
          'Lowered tone partly from lip rounding — relax lips to isolate throat depth.',
        badge: 'Lip Pucker',
        riskLevel: 'moderate',
      };
    }

    if (dfDelta <= -18) {
      return {
        severity: 'optimal',
        title: 'Open Low Placement',
        detail:
          frame.rColorStrength >= 0.55
            ? 'Grounded low larynx with clear American r-coloring.'
            : 'Relaxed low larynx resonance without artificial lip rounding.',
        badge: 'Open Low',
        riskLevel: 'low',
      };
    }

    if (dfDelta >= 45) {
      return {
        severity: 'caution',
        title: 'Larynx riding high',
        detail: 'Soften the back of the tongue and breathe like the start of a yawn.',
        badge: 'High Larynx',
        riskLevel: 'moderate',
      };
    }

    return {
      severity: 'neutral',
      title: 'Near baseline depth',
      detail: 'Drop gently into an easy yawn sensation to open and deepen throat space.',
      badge: 'Baseline',
      riskLevel: 'low',
    };
  }

  if (mode === 'projection') {
    const loud = frame.dbRel >= 4;
    const jawLocked =
      video !== null && video.faceDetected && video.jawOpenDelta < 0.05;
    const chinUp =
      video !== null && video.faceDetected && video.headPitchDeltaDeg > 8;
    const larynxRising = dfDelta > 35;

    if (loud && (larynxRising || jawLocked || chinUp)) {
      const drivers: string[] = [];
      if (larynxRising) drivers.push('rising larynx');
      if (jawLocked) drivers.push('locked jaw');
      if (chinUp) drivers.push('chin tilt');
      const riskLevel =
        drivers.length >= 2 || dfDelta > 70 || (video?.headPitchDeltaDeg ?? 0) > 12
          ? 'elevated'
          : 'moderate';
      return {
        severity: 'caution',
        title: 'Estimated Tension Risk',
        detail: `Drop jaw / level chin to project without throat push (${drivers.join(', ')}).`,
        badge: riskLevel === 'elevated' ? 'Elevated Risk' : 'Moderate Risk',
        riskLevel,
      };
    }

    if (loud && frame.ringScore >= 55 && !larynxRising) {
      return {
        severity: 'optimal',
        title: 'Forward Ring, Open Throat',
        detail: 'Strong 2–4 kHz oral ring carrying loudness with low tension risk.',
        badge: 'Low Risk',
        riskLevel: 'low',
      };
    }

    if (frame.ringScore < 35 && loud) {
      return {
        severity: 'neutral',
        title: 'Add forward mask ring',
        detail: 'Aim a brighter "nay" sensation behind the upper teeth instead of pushing.',
        badge: 'Needs Ring',
        riskLevel: 'low',
      };
    }

    return {
      severity: 'neutral',
      title: 'Speak slightly louder',
      detail: 'Aim for +4 to +8 dB with relaxed jaw drop and bright 2–4 kHz ring.',
      badge: 'Low Risk',
      riskLevel: 'low',
    };
  }

  // High Clarity mode
  const pitchHigh =
    frame.f0 !== null &&
    (frame.f0 > profile.baselineF0 * 1.45 || frame.f0 > 260);
  const chinLift =
    video !== null && video.faceDetected && video.headPitchDeltaDeg > 8;
  const larynxSpike = dfDelta > 45;

  if (pitchHigh && (chinLift || larynxSpike)) {
    const elevated = chinLift && larynxSpike;
    return {
      severity: 'caution',
      title: 'Estimated Tension Risk',
      detail: chinLift
        ? 'Chin lifting with pitch — keep head level and let the tone spin lightly.'
        : 'Larynx climbing with pitch — keep throat wide and release jaw tension.',
      badge: elevated ? 'Elevated Risk' : 'Chin / Larynx',
      riskLevel: elevated ? 'elevated' : 'moderate',
    };
  }

  if (frame.clarityZone === 'breathy') {
    return {
      severity: 'neutral',
      title: 'Slightly breathy tone',
      detail: 'Add a tiny forward hum buzz for crisp harmonic closure (higher CPPS).',
      badge: 'Breathy',
      riskLevel: 'low',
    };
  }

  if (frame.clarityZone === 'pressed') {
    return {
      severity: 'caution',
      title: 'Estimated Tension Risk',
      detail: 'Tone feels pressed — ease airflow slightly and loosen the jaw.',
      badge: 'Pressed',
      riskLevel: 'moderate',
    };
  }

  return {
    severity: 'optimal',
    title: 'Clear, Balanced Ring',
    detail: 'Clean harmonic clarity with level posture and relaxed larynx.',
    badge: 'Clear',
    riskLevel: 'low',
  };
}

export function summarizeTake(
  frames: FrameMetrics[],
  durationSec: number,
  profile: CalibrationProfile,
): TakeSummary {
  const voiced = frames.filter((f) => f.isVoiced);
  const steadyPoints: VoicedPoint[] = [];
  const vowelCounts = new Map<IpaVowelId, number>();

  let dfSum = 0;
  let dfCount = 0;
  let peakDbRel = -40;
  let ringSum = 0;
  let cppsSum = 0;
  let peakF0: number | null = null;
  let claritySum = 0;

  let lipPuckerHits = 0;
  let tensionRiskHits = 0;
  let chinLiftHits = 0;
  let distanceHits = 0;
  let highPitchHits = 0;

  for (const f of voiced) {
    if (f.dbRel > peakDbRel) peakDbRel = f.dbRel;
    ringSum += f.ringScore;
    cppsSum += f.cpps;
    claritySum += f.clarityAxis;

    if (f.f0 !== null && (peakF0 === null || f.f0 > peakF0)) {
      peakF0 = f.f0;
    }

    if (f.isHighPitch) highPitchHits++;

    if (f.dfDelta !== null && Number.isFinite(f.dfDelta)) {
      dfSum += f.dfDelta;
      dfCount++;
    }

    if (f.isSteadyVowel && !f.isHighPitch && f.ipaX !== null && f.ipaY !== null) {
      steadyPoints.push({
        x: f.ipaX,
        y: f.ipaY,
        rColor: f.rColorStrength,
        t: f.t,
      });
      if (f.nearestVowel) {
        vowelCounts.set(f.nearestVowel, (vowelCounts.get(f.nearestVowel) ?? 0) + 1);
      }
    }

    if (f.dfDelta !== null && f.dfDelta <= -18 && f.video && f.video.mouthPuckerDelta >= 0.22) {
      lipPuckerHits++;
    }
    if (f.video && f.video.headPitchDeltaDeg > 8) {
      chinLiftHits++;
    }
    if (
      f.dbRel >= 4 &&
      ((f.dfDelta ?? 0) > 35 ||
        (f.video?.faceDetected && (f.video.jawOpenDelta < 0.05 || f.video.headPitchDeltaDeg > 8)))
    ) {
      tensionRiskHits++;
    }
    if (f.video && f.video.distanceWarning !== 'ok') {
      distanceHits++;
    }
  }

  let dominantVowel: IpaVowelId | null = null;
  let bestCount = 0;
  for (const [vowel, count] of vowelCounts) {
    if (count > bestCount) {
      bestCount = count;
      dominantVowel = vowel;
    }
  }

  // Downsample breadcrumbs to keep SVG cluster super clean (<= 48 points)
  let sampledPoints = steadyPoints;
  if (steadyPoints.length > 48) {
    const step = steadyPoints.length / 48;
    sampledPoints = [];
    for (let i = 0; i < 48; i++) {
      sampledPoints.push(steadyPoints[Math.floor(i * step)]);
    }
  }

  const count = voiced.length;
  const avgClarity = count > 0 ? claritySum / count : 0;
  const clarityZone =
    avgClarity <= -0.32 ? 'breathy' : avgClarity >= 0.34 ? 'pressed' : 'clear';

  const flags: string[] = [];
  if (tensionRiskHits >= 3) flags.push('Est. Tension Risk');
  if (chinLiftHits >= 3) flags.push('Chin Lift >8°');
  if (lipPuckerHits >= 3) flags.push('Lip Rounding');
  if (distanceHits >= 4) flags.push('Mic Distance Shift');
  if (highPitchHits >= 4) flags.push('High Pitch (>350 Hz)');
  if (
    peakF0 !== null &&
    peakF0 > profile.baselineF0 * 1.45 &&
    chinLiftHits < 3 &&
    tensionRiskHits < 3 &&
    clarityZone === 'clear'
  ) {
    flags.push('Clear High Spin');
  }

  return {
    durationSec: Number.isFinite(durationSec) ? durationSec : 0,
    voicedFrameCount: count,
    dominantVowel,
    avgDfDelta: dfCount > 0 ? dfSum / dfCount : null,
    peakDbRel: count > 0 ? peakDbRel : -40,
    avgRingScore: count > 0 ? ringSum / count : 0,
    avgCpps: count > 0 ? cppsSum / count : 0,
    clarityZone,
    peakF0,
    flags,
    voicedPoints: sampledPoints,
  };
}
