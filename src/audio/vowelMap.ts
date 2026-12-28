import { clamp, type CalibrationProfile, type IpaVowelId } from '../types/vocal';

export interface IpaVowelSpec {
  id: IpaVowelId;
  symbol: string;
  example: string;
  zone: 'front' | 'central' | 'back';
  /** Canonical normalized trapezoid coordinates (0..1, top=high, left=front) */
  x: number;
  y: number;
  isRColored?: boolean;
}

/**
 * Classic 12-vowel American English IPA quadrilateral layout.
 * Left edge slopes from x=0.10 (High Front /i/) to x=0.35 (Low Front /æ/).
 * Right edge is vertical near x=0.90 (Back /u, ʊ, ɔ, ɑ/).
 */
export const IPA_VOWELS: readonly IpaVowelSpec[] = [
  // Front
  { id: 'i', symbol: '/i/', example: 'heed', zone: 'front', x: 0.12, y: 0.12 },
  { id: 'ɪ', symbol: '/ɪ/', example: 'hid', zone: 'front', x: 0.24, y: 0.27 },
  { id: 'ɛ', symbol: '/ɛ/', example: 'head', zone: 'front', x: 0.28, y: 0.56 },
  { id: 'æ', symbol: '/æ/', example: 'had', zone: 'front', x: 0.36, y: 0.84 },
  // Central
  { id: 'ə', symbol: '/ə/', example: 'sofa', zone: 'central', x: 0.52, y: 0.48 },
  { id: 'ɜ˞', symbol: '/ɜ˞/', example: 'bird', zone: 'central', x: 0.58, y: 0.41, isRColored: true },
  { id: 'ɚ', symbol: '/ɚ/', example: 'butter', zone: 'central', x: 0.62, y: 0.58, isRColored: true },
  { id: 'ʌ', symbol: '/ʌ/', example: 'bud', zone: 'central', x: 0.60, y: 0.72 },
  // Back
  { id: 'u', symbol: '/u/', example: "who'd", zone: 'back', x: 0.88, y: 0.13 },
  { id: 'ʊ', symbol: '/ʊ/', example: 'hood', zone: 'back', x: 0.77, y: 0.29 },
  { id: 'ɔ', symbol: '/ɔ/', example: 'thought', zone: 'back', x: 0.88, y: 0.58 },
  { id: 'ɑ', symbol: '/ɑ/', example: 'hot', zone: 'back', x: 0.88, y: 0.86 },
] as const;

export function hzToBark(hz: number): number {
  const f = Math.max(20, Number.isFinite(hz) ? hz : 20);
  return 6 * Math.asinh(f / 600);
}

export interface VowelMapResult {
  ipaX: number;
  ipaY: number;
  nearestVowel: IpaVowelId;
  rColorStrength: number;
}

/**
 * Warps measured F1/F2/F3 (in Bark space) onto the user's personalized
 * normalized IPA trapezoid anchored by calibrated /i, æ, ɑ, u/ + /ə/.
 */
export function mapFormantsToIpa(
  f1: number,
  f2: number,
  f3: number | null,
  profile: Pick<CalibrationProfile, 'vowels'>,
): VowelMapResult {
  const vi = profile.vowels['i'];
  const vae = profile.vowels['æ'];
  const va = profile.vowels['ɑ'];
  const vu = profile.vowels['u'];
  const vs = profile.vowels['ə'];
  const vr = profile.vowels['ɜ˞'];

  const bF1 = hzToBark(f1);
  const bF2 = hzToBark(f2);

  const highBark = (hzToBark(vi.f1) + hzToBark(vu.f1)) / 2;
  const lowBark = (hzToBark(vae.f1) + hzToBark(va.f1)) / 2;
  const spanF1 = Math.max(1.2, lowBark - highBark);

  // Y: 0.12 (High) -> 0.86 (Low)
  const vRaw = (bF1 - highBark) / spanF1;
  // Softly pull calibration /ə/ toward vertical center (0.48)
  const midTarget = (hzToBark(vs.f1) - highBark) / spanF1;
  const midShift = Number.isFinite(midTarget) ? clamp(0.49 - midTarget, -0.14, 0.14) : 0;
  const vAdj = clamp(vRaw + midShift * (1 - Math.abs(2 * clamp(vRaw, 0, 1) - 1)), -0.06, 1.06);
  const ipaY = clamp(0.12 + vAdj * (0.86 - 0.12), 0.05, 0.95);

  // Interpolate left (front) and right (back) Bark bounds at this height
  const vClamped = clamp(vAdj, 0, 1);
  const frontBark = hzToBark(vi.f2) * (1 - vClamped) + hzToBark(vae.f2) * vClamped;
  const backBark = hzToBark(vu.f2) * (1 - vClamped) + hzToBark(va.f2) * vClamped;
  const spanF2 = Math.max(1.5, frontBark - backBark);

  const uRaw = clamp((frontBark - bF2) / spanF2, -0.06, 1.06);
  // Slanted IPA trapezoid left edge goes from x=0.12 (top) to x=0.36 (bottom)
  const leftEdge = 0.12 + vClamped * (0.36 - 0.12);
  const rightEdge = 0.88;
  const ipaX = clamp(leftEdge + uRaw * (rightEdge - leftEdge), 0.05, 0.95);

  // R-coloring strength driven by F3 dropping sharply toward F2
  let rColorStrength = 0;
  if (f3 !== null && Number.isFinite(f3) && f3 > f2) {
    const gap = f3 - f2;
    const rGap = Math.max(180, vr.f3 - vr.f2);
    const neutralGap = Math.max(rGap + 350, vs.f3 - vs.f2);
    const triggerHigh = Math.min(920, neutralGap * 0.82);
    const triggerLow = Math.max(220, rGap + 120);
    rColorStrength = clamp((triggerHigh - gap) / Math.max(180, triggerHigh - triggerLow), 0, 1);
  }

  // Nearest IPA monophthong (weighting r-colored vowels strongly when F3 drops)
  let nearestVowel: IpaVowelId = 'ə';
  let bestDist = Infinity;

  for (const v of IPA_VOWELS) {
    let dist = Math.hypot(ipaX - v.x, ipaY - v.y);
    if (v.isRColored) {
      dist += rColorStrength >= 0.45 ? -0.14 * rColorStrength : 0.14;
    } else if (v.id === 'ə' || v.id === 'ʌ') {
      dist += rColorStrength >= 0.6 ? 0.09 : 0;
    }
    if (dist < bestDist) {
      bestDist = dist;
      nearestVowel = v.id;
    }
  }

  return { ipaX, ipaY, nearestVowel, rColorStrength };
}

export function hzToNoteLabel(hz: number | null): string {
  if (hz === null || !Number.isFinite(hz) || hz < 40 || hz > 2000) return '—';
  const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  const noteName = notes[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${noteName}${octave}`;
}
