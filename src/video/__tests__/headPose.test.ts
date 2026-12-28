import {
  computeFaceScale,
  evaluateDistanceWarning,
  extractHeadPitchDeg,
} from '../headPose';

describe('headPose & mic distance helpers', () => {
  it('returns ~0 deg for identity transformation matrix', () => {
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    expect(Math.abs(extractHeadPitchDeg(identity))).toBeLessThan(0.01);
  });

  it('extracts positive head pitch when chin tilts upward', () => {
    const deg = 14;
    const rad = (deg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    // Column-major Rx(rad): m[5]=c, m[6]=s, m[9]=-s, m[10]=c
    const rot = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
    expect(extractHeadPitchDeg(rot)).toBeCloseTo(deg, 2);
  });

  it('flags >20% distance shift from baseline scale', () => {
    expect(evaluateDistanceWarning(0.4, 0.4).distanceWarning).toBe('ok');
    expect(evaluateDistanceWarning(0.5, 0.4).distanceWarning).toBe('too_close');
    expect(evaluateDistanceWarning(0.3, 0.4).distanceWarning).toBe('too_far');
  });

  it('computes normalized face bounding-box scale cleanly', () => {
    const scale = computeFaceScale([
      { x: 0.25, y: 0.2 },
      { x: 0.75, y: 0.8 },
    ]);
    expect(scale).toBeCloseTo(0.55, 4);
  });
});
