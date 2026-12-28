export type TrainingMode = 'deep' | 'projection' | 'clarity';

export type InputMode = 'audio' | 'video';

export type VoicePresetId = 'low' | 'mid' | 'high';

export type IpaVowelId =
  | 'i'
  | 'ɪ'
  | 'ɛ'
  | 'æ'
  | 'ə'
  | 'ɜ˞'
  | 'ɚ'
  | 'ʌ'
  | 'u'
  | 'ʊ'
  | 'ɔ'
  | 'ɑ';

export type CalibrationVowelKey = 'i' | 'æ' | 'ɑ' | 'u' | 'ə' | 'ɜ˞';

export interface FormantAnchor {
  f1: number;
  f2: number;
  f3: number;
  f4?: number;
  f0?: number;
}

export interface VisualBaseline {
  headPitchDeg: number;
  jawOpen: number;
  mouthPucker: number;
  mouthStretch: number;
  faceScale: number;
}

export interface CalibrationProfile {
  version: number;
  calibratedAt: number | null;
  isDefaultPreset: boolean;
  presetId: VoicePresetId;
  noiseFloorDb: number;
  baselineSpeakingDb: number;
  baselineF0: number;
  lpcOrder: 10 | 12;
  vowels: Record<CalibrationVowelKey, FormantAnchor>;
  baselineDf: number;
  yawnDf: number;
  yawnDeltaDf: number;
  baselineRingRatioDb: number;
  brightRingRatioDb: number;
  baselineCpps: number;
  baselineH1H2: number;
  visualBaseline: VisualBaseline | null;
}

export type DistanceWarning = 'ok' | 'too_close' | 'too_far';

export interface VideoMetrics {
  faceDetected: boolean;
  jawOpen: number;
  jawOpenDelta: number;
  mouthPucker: number;
  mouthPuckerDelta: number;
  mouthFunnel: number;
  mouthStretch: number;
  headPitchDeg: number;
  headPitchDeltaDeg: number;
  faceScaleRatio: number;
  distanceWarning: DistanceWarning;
}

export type ClarityZone = 'breathy' | 'clear' | 'pressed';

export interface FrameMetrics {
  t: number;
  rms: number;
  dbFs: number;
  dbRel: number;
  spectralFlux: number;
  f0: number | null;
  voicingProb: number;
  isVoiced: boolean;
  isSteadyVowel: boolean;
  isHighPitch: boolean;
  f1: number | null;
  f2: number | null;
  f3: number | null;
  f4: number | null;
  df: number | null;
  dfDelta: number | null;
  ipaX: number | null;
  ipaY: number | null;
  nearestVowel: IpaVowelId | null;
  rColorStrength: number;
  ringRatioDb: number;
  ringScore: number;
  cpps: number;
  h1MinusH2: number;
  clarityAxis: number;
  clarityZone: ClarityZone;
  video: VideoMetrics | null;
}

export interface CoachingCue {
  severity: 'optimal' | 'caution' | 'neutral';
  title: string;
  detail: string;
  badge: string;
  riskLevel?: 'low' | 'moderate' | 'elevated';
}

export interface VideoFrameSnapshot {
  t: number;
  dataUrl: string;
}

export interface VoicedPoint {
  x: number;
  y: number;
  rColor: number;
  t: number;
}

export interface TakeSummary {
  durationSec: number;
  voicedFrameCount: number;
  dominantVowel: IpaVowelId | null;
  avgDfDelta: number | null;
  peakDbRel: number;
  avgRingScore: number;
  avgCpps: number;
  clarityZone: ClarityZone;
  peakF0: number | null;
  flags: string[];
  voicedPoints: VoicedPoint[];
}

export interface TakeRecord {
  id: string;
  index: number;
  mode: TrainingMode;
  drillId: string | null;
  createdAt: number;
  durationSec: number;
  sampleRate: number;
  pcm: Float32Array;
  frames: FrameMetrics[];
  videoFrames: VideoFrameSnapshot[];
  summary: TakeSummary;
}

export type DrillCategory =
  | 'vowel'
  | 'minimal-pair'
  | 'phrase'
  | 'siren'
  | 'custom';

export interface DrillCard {
  id: string;
  mode: TrainingMode;
  category: DrillCategory;
  title: string;
  prompt: string;
  hint: string;
  targetVowels: IpaVowelId[];
  isCustom?: boolean;
}

export function safeNum(value: number | null | undefined, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}
