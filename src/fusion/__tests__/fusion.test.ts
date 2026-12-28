import { createDefaultProfile } from '../calibration';
import { evaluateCoachingCue, summarizeTake } from '../coach';
import type { FrameMetrics } from '../../types/vocal';

function makeFrame(overrides: Partial<FrameMetrics> = {}): FrameMetrics {
  return {
    t: 100,
    rms: 0.1,
    dbFs: -22,
    dbRel: 0,
    spectralFlux: 0.05,
    f0: 150,
    voicingProb: 0.9,
    isVoiced: true,
    isSteadyVowel: true,
    isHighPitch: false,
    f1: 500,
    f2: 1400,
    f3: 2450,
    f4: 3400,
    df: 1000,
    dfDelta: 0,
    ipaX: 0.52,
    ipaY: 0.48,
    nearestVowel: 'ə',
    rColorStrength: 0,
    ringRatioDb: -14,
    ringScore: 45,
    cpps: 9.5,
    h1MinusH2: 2.5,
    clarityAxis: 0.05,
    clarityZone: 'clear',
    video: null,
    ...overrides,
  };
}

describe('Multimodal coaching rules', () => {
  const profile = createDefaultProfile('mid');

  it('rewards open low placement when ΔDf < 0 and lips are neutral', () => {
    const cue = evaluateCoachingCue(
      'deep',
      makeFrame({
        dfDelta: -45,
        video: {
          faceDetected: true,
          jawOpen: 0.25,
          jawOpenDelta: 0.15,
          mouthPucker: 0.08,
          mouthPuckerDelta: 0.02,
          mouthFunnel: 0.05,
          mouthStretch: 0.1,
          headPitchDeg: 0,
          headPitchDeltaDeg: 0,
          faceScaleRatio: 1,
          distanceWarning: 'ok',
        },
      }),
      profile,
    );
    expect(cue.severity).toBe('optimal');
    expect(cue.title).toContain('Open Low Placement');
  });

  it('flags lip rounding when ΔDf < 0 is paired with high mouthPucker', () => {
    const cue = evaluateCoachingCue(
      'deep',
      makeFrame({
        dfDelta: -45,
        video: {
          faceDetected: true,
          jawOpen: 0.1,
          jawOpenDelta: 0.02,
          mouthPucker: 0.55,
          mouthPuckerDelta: 0.45,
          mouthFunnel: 0.2,
          mouthStretch: 0.02,
          headPitchDeg: 0,
          headPitchDeltaDeg: 0,
          faceScaleRatio: 1,
          distanceWarning: 'ok',
        },
      }),
      profile,
    );
    expect(cue.severity).toBe('caution');
    expect(cue.detail.toLowerCase()).toContain('lip rounding');
  });

  it('triggers non-clinical Estimated Tension Risk on loud projection with chin tilt / rising larynx', () => {
    const cue = evaluateCoachingCue(
      'projection',
      makeFrame({
        dbRel: 7.5,
        dfDelta: 50,
        video: {
          faceDetected: true,
          jawOpen: 0.06,
          jawOpenDelta: 0.01,
          mouthPucker: 0.05,
          mouthPuckerDelta: 0,
          mouthFunnel: 0,
          mouthStretch: 0.1,
          headPitchDeg: 11,
          headPitchDeltaDeg: 11,
          faceScaleRatio: 1,
          distanceWarning: 'ok',
        },
      }),
      profile,
    );
    expect(cue.severity).toBe('caution');
    expect(cue.title).toBe('Estimated Tension Risk');
    expect(cue.riskLevel).toBe('elevated');
  });

  it('warns about chin lifting during elevated high-pitch phonation', () => {
    const cue = evaluateCoachingCue(
      'clarity',
      makeFrame({
        f0: 340,
        dfDelta: 20,
        video: {
          faceDetected: true,
          jawOpen: 0.2,
          jawOpenDelta: 0.1,
          mouthPucker: 0.05,
          mouthPuckerDelta: 0,
          mouthFunnel: 0,
          mouthStretch: 0.15,
          headPitchDeg: 12,
          headPitchDeltaDeg: 12,
          faceScaleRatio: 1,
          distanceWarning: 'ok',
        },
      }),
      profile,
    );
    expect(cue.severity).toBe('caution');
    expect(cue.detail.toLowerCase()).toContain('chin lifting');
  });

  it('summarizes take clusters and flags cleanly', () => {
    const frames = Array.from({ length: 10 }, (_, i) =>
      makeFrame({ t: i * 25, dfDelta: -32, nearestVowel: 'ɑ', ipaX: 0.85, ipaY: 0.84 }),
    );
    const summary = summarizeTake(frames, 0.25, profile);
    expect(summary.dominantVowel).toBe('ɑ');
    expect(summary.avgDfDelta).toBeCloseTo(-32, 1);
    expect(summary.voicedPoints.length).toBe(10);
  });
});
