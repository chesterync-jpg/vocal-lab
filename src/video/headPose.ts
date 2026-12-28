import { clamp, type DistanceWarning } from '../types/vocal';

/**
 * Extracts vertical head pitch angle (degrees) from MediaPipe's column-major
 * 4x4 facial transformation matrix.
 * Sign convention: positive degrees = chin tilted upward (head tipping back).
 */
export function extractHeadPitchDeg(matrix4x4: ArrayLike<number>): number {
  if (!matrix4x4 || matrix4x4.length < 11) return 0;
  // Column-major 4x4 matrix: R20 = m[8], R12 = m[9], R22 = m[10]
  // For Rx(pitch), R12 = -sin(pitch) and hypot(R20, R22) = |cos(pitch)|
  const m8 = matrix4x4[8];
  const m9 = matrix4x4[9];
  const m10 = matrix4x4[10];
  if (!Number.isFinite(m8) || !Number.isFinite(m9) || !Number.isFinite(m10)) {
    return 0;
  }
  const pitchRad = Math.atan2(-m9, Math.hypot(m8, m10));
  const deg = (pitchRad * 180) / Math.PI;
  return clamp(deg, -60, 60);
}

export interface LandmarkLike {
  x: number;
  y: number;
}

/**
 * Computes normalized face bounding-box scale (mean of width & height in 0..1 coords)
 * from MediaPipe face landmarks to detect camera/mic distance drift.
 */
export function computeFaceScale(landmarks: LandmarkLike[]): number {
  if (!landmarks || landmarks.length === 0) return 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const lm of landmarks) {
    if (!Number.isFinite(lm.x) || !Number.isFinite(lm.y)) continue;
    if (lm.x < minX) minX = lm.x;
    if (lm.x > maxX) maxX = lm.x;
    if (lm.y < minY) minY = lm.y;
    if (lm.y > maxY) maxY = lm.y;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return 0;
  const w = Math.max(0, maxX - minX);
  const h = Math.max(0, maxY - minY);
  return (w + h) / 2;
}

export function evaluateDistanceWarning(
  currentScale: number,
  baselineScale: number | null,
): { faceScaleRatio: number; distanceWarning: DistanceWarning } {
  if (
    !Number.isFinite(currentScale) ||
    currentScale <= 0.01 ||
    baselineScale === null ||
    !Number.isFinite(baselineScale) ||
    baselineScale <= 0.01
  ) {
    return { faceScaleRatio: 1, distanceWarning: 'ok' };
  }

  const ratio = clamp(currentScale / baselineScale, 0.2, 4);
  if (ratio > 1.2) return { faceScaleRatio: ratio, distanceWarning: 'too_close' };
  if (ratio < 0.8) return { faceScaleRatio: ratio, distanceWarning: 'too_far' };
  return { faceScaleRatio: ratio, distanceWarning: 'ok' };
}
