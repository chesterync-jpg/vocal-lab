import {
  type CalibrationProfile,
  type CalibrationVowelKey,
  type FormantAnchor,
  type FrameMetrics,
  type VoicePresetId,
} from '../types/vocal';
import { computeFormantDispersion } from '../audio/lpc';

const STORAGE_KEY = 'vocal-lab:calibration:v1';

export function chooseAdaptiveLpcOrder(baselineF0: number): 10 | 12 {
  return baselineF0 > 180 ? 10 : 12;
}

const PRESET_VOWELS: Record<
  VoicePresetId,
  Record<CalibrationVowelKey, FormantAnchor>
> = {
  low: {
    'i': { f1: 270, f2: 2290, f3: 3010, f4: 3450, f0: 115 },
    'æ': { f1: 660, f2: 1720, f3: 2410, f4: 3350, f0: 115 },
    'ɑ': { f1: 730, f2: 1090, f3: 2440, f4: 3400, f0: 110 },
    'u': { f1: 300, f2: 870, f3: 2240, f4: 3300, f0: 115 },
    'ə': { f1: 500, f2: 1400, f3: 2450, f4: 3400, f0: 115 },
    'ɜ˞': { f1: 490, f2: 1350, f3: 1690, f4: 3320, f0: 115 },
  },
  mid: {
    'i': { f1: 300, f2: 2520, f3: 3150, f4: 3750, f0: 170 },
    'æ': { f1: 740, f2: 1890, f3: 2610, f4: 3650, f0: 170 },
    'ɑ': { f1: 790, f2: 1180, f3: 2600, f4: 3700, f0: 165 },
    'u': { f1: 340, f2: 920, f3: 2460, f4: 3600, f0: 170 },
    'ə': { f1: 530, f2: 1560, f3: 2620, f4: 3700, f0: 170 },
    'ɜ˞': { f1: 510, f2: 1480, f3: 1840, f4: 3600, f0: 170 },
  },
  high: {
    'i': { f1: 320, f2: 2780, f3: 3310, f4: 4050, f0: 225 },
    'æ': { f1: 860, f2: 2050, f3: 2850, f4: 3980, f0: 225 },
    'ɑ': { f1: 850, f2: 1220, f3: 2810, f4: 4020, f0: 220 },
    'u': { f1: 370, f2: 950, f3: 2670, f4: 3950, f0: 225 },
    'ə': { f1: 560, f2: 1720, f3: 2820, f4: 4000, f0: 225 },
    'ɜ˞': { f1: 520, f2: 1620, f3: 1960, f4: 3920, f0: 225 },
  },
};

export function createDefaultProfile(
  presetId: VoicePresetId = 'mid',
): CalibrationProfile {
  const vowels = PRESET_VOWELS[presetId];
  const baseF0 = presetId === 'low' ? 115 : presetId === 'high' ? 225 : 170;
  const s = vowels['ə'];
  const baselineDf =
    computeFormantDispersion(s.f1, s.f2, s.f3, s.f4 ?? null) ?? 1020;

  return {
    version: 1,
    calibratedAt: null,
    isDefaultPreset: true,
    presetId,
    noiseFloorDb: -54,
    baselineSpeakingDb: -24,
    baselineF0: baseF0,
    lpcOrder: chooseAdaptiveLpcOrder(baseF0),
    vowels: {
      'i': { ...vowels['i'] },
      'æ': { ...vowels['æ'] },
      'ɑ': { ...vowels['ɑ'] },
      'u': { ...vowels['u'] },
      'ə': { ...vowels['ə'] },
      'ɜ˞': { ...vowels['ɜ˞'] },
    },
    baselineDf,
    yawnDf: baselineDf - 65,
    yawnDeltaDf: -65,
    baselineRingRatioDb: -16,
    brightRingRatioDb: -7,
    baselineCpps: 8.5,
    baselineH1H2: 2.5,
    visualBaseline: null,
  };
}

function median(values: number[], fallback: number): number {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return fallback;
  valid.sort((a, b) => a - b);
  const mid = valid.length >> 1;
  return valid.length % 2 === 1
    ? valid[mid]
    : (valid[mid - 1] + valid[mid]) / 2;
}

export function aggregateAnchorFrames(
  frames: FrameMetrics[],
  fallback: FormantAnchor,
): FormantAnchor {
  const voiced = frames.filter((f) => f.isVoiced && f.f1 !== null && f.f2 !== null);
  const source = voiced.length >= 3 ? voiced : frames.filter((f) => f.f1 !== null && f.f2 !== null);
  if (source.length === 0) return { ...fallback };

  return {
    f1: median(source.map((f) => f.f1 ?? NaN), fallback.f1),
    f2: median(source.map((f) => f.f2 ?? NaN), fallback.f2),
    f3: median(source.map((f) => f.f3 ?? NaN), fallback.f3),
    f4: median(source.map((f) => f.f4 ?? NaN), fallback.f4 ?? fallback.f3 + 950),
    f0: median(source.map((f) => f.f0 ?? NaN), fallback.f0 ?? 160),
  };
}

export function loadCalibration(): CalibrationProfile | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CalibrationProfile>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !parsed.vowels ||
      !parsed.vowels['i'] ||
      !parsed.vowels['æ'] ||
      !parsed.vowels['ɑ'] ||
      !parsed.vowels['u'] ||
      !parsed.vowels['ə'] ||
      !parsed.vowels['ɜ˞']
    ) {
      return null;
    }
    const base = createDefaultProfile(parsed.presetId ?? 'mid');
    return {
      ...base,
      ...parsed,
      lpcOrder: parsed.lpcOrder === 10 || parsed.lpcOrder === 12
        ? parsed.lpcOrder
        : chooseAdaptiveLpcOrder(parsed.baselineF0 ?? base.baselineF0),
    };
  } catch {
    return null;
  }
}

export function saveCalibration(profile: CalibrationProfile): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota/storage errors in private browsing
  }
}

export function clearCalibration(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
