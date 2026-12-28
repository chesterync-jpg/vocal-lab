import {
  clamp,
  type CalibrationProfile,
  type FrameMetrics,
  type VideoMetrics,
} from '../types/vocal';
import {
  computeClarityComposite,
  computeRingScore,
  computeSpectralMetrics,
} from './clarity';
import { hammingWindow } from './fft';
import {
  computeFormantDispersion,
  extractFormants,
  FormantTracker,
} from './lpc';
import { downsampleTo11025, preEmphasis, TARGET_LPC_SAMPLE_RATE } from './resample';
import { mapFormantsToIpa } from './vowelMap';
import { estimatePitchYIN } from './yin';

/**
 * Stateful frame analyzer turning incoming native Float32 PCM hops (~21–25 ms)
 * into clean, NaN-free FrameMetrics aligned with user calibration.
 */
export class VocalFrameAnalyzer {
  private sampleRate: number;
  private profile: CalibrationProfile;
  private fullRing: Float32Array;
  private lpcRing: Float32Array;
  private prevNormMag: Float32Array | null = null;
  private cepstrumHistory: Float32Array[] = [];
  private formantTracker = new FormantTracker(0.35);
  private smoothedDbRel = -30;
  private lastFlux = 0;

  private readonly lpcWindowLen = 320; // ~29 ms at 11.025 kHz
  private readonly yinWindowLen = 512; // ~46.4 ms at 11.025 kHz

  constructor(sampleRate: number, profile: CalibrationProfile) {
    this.sampleRate = sampleRate > 8000 ? sampleRate : 48000;
    this.profile = profile;
    this.fullRing = new Float32Array(2048);
    this.lpcRing = new Float32Array(this.yinWindowLen);
  }

  setProfile(profile: CalibrationProfile): void {
    this.profile = profile;
  }

  setSampleRate(sampleRate: number): void {
    if (sampleRate > 8000 && Math.abs(sampleRate - this.sampleRate) > 100) {
      this.sampleRate = sampleRate;
      this.reset();
    }
  }

  reset(): void {
    this.fullRing.fill(0);
    this.lpcRing.fill(0);
    this.prevNormMag = null;
    this.cepstrumHistory = [];
    this.formantTracker.reset();
    this.smoothedDbRel = -30;
    this.lastFlux = 0;
  }

  private pushIntoRing(ring: Float32Array, chunk: Float32Array): void {
    if (chunk.length >= ring.length) {
      ring.set(chunk.subarray(chunk.length - ring.length));
      return;
    }
    ring.copyWithin(0, chunk.length);
    ring.set(chunk, ring.length - chunk.length);
  }

  analyze(
    chunk: Float32Array,
    timestampMs: number,
    video: VideoMetrics | null = null,
  ): FrameMetrics {
    this.pushIntoRing(this.fullRing, chunk);

    const dsChunk = downsampleTo11025(chunk, this.sampleRate, TARGET_LPC_SAMPLE_RATE);
    this.pushIntoRing(this.lpcRing, dsChunk);

    // Pitch & voicing via YIN on 512-sample 11.025 kHz rolling window
    const yin = estimatePitchYIN(this.lpcRing, TARGET_LPC_SAMPLE_RATE, 65, 850, 0.12);

    // Full-bandwidth spectrum, RMS, spectral flux, ring ratio, CPPS, H1−H2
    const spec = computeSpectralMetrics(
      this.fullRing,
      this.sampleRate,
      this.prevNormMag,
      yin.f0,
      this.cepstrumHistory,
      2048,
    );
    this.prevNormMag = spec.normMag;

    const gateDb = Math.max(-68, this.profile.noiseFloorDb + 9);
    const aboveGate = spec.dbFs > gateDb;
    const isVoiced = aboveGate && yin.f0 !== null && yin.voicingProb >= 0.52;
    const isHighPitch = isVoiced && yin.f0 !== null && yin.f0 > 350;

    // Steady-state vowel gate filters silence, fricatives (/s, f/), and plosive bursts (/t, k/)
    const isSteadyVowel = isVoiced && spec.spectralFlux < 0.28;
    this.lastFlux = 0.6 * this.lastFlux + 0.4 * spec.spectralFlux;

    // Formants (computed via Burg LPC on 29 ms Hamming-windowed pre-emphasized frame)
    let tracked = {
      f1: null as number | null,
      f2: null as number | null,
      f3: null as number | null,
      f4: null as number | null,
    };

    if (isVoiced && !isHighPitch) {
      const preAll = preEmphasis(this.lpcRing, 0.97);
      const slice = preAll.subarray(preAll.length - this.lpcWindowLen);
      const win = hammingWindow(slice.length);
      const windowed = new Float32Array(slice.length);
      for (let i = 0; i < slice.length; i++) {
        windowed[i] = slice[i] * win[i];
      }
      const rawFormants = extractFormants(
        windowed,
        this.profile.lpcOrder,
        TARGET_LPC_SAMPLE_RATE,
        this.profile.presetId,
      );
      tracked = this.formantTracker.update(rawFormants, timestampMs, isSteadyVowel || yin.voicingProb > 0.72);
    } else if (!isVoiced) {
      tracked = this.formantTracker.update(
        { f1: null, f2: null, f3: null, f4: null, candidates: [] },
        timestampMs,
        false,
      );
    }

    const df = computeFormantDispersion(tracked.f1, tracked.f2, tracked.f3, tracked.f4);
    const dfDelta =
      df !== null && Number.isFinite(this.profile.baselineDf)
        ? clamp(df - this.profile.baselineDf, -450, 450)
        : null;

    let ipaX: number | null = null;
    let ipaY: number | null = null;
    let nearestVowel: FrameMetrics['nearestVowel'] = null;
    let rColorStrength = 0;

    if (isVoiced && !isHighPitch && tracked.f1 !== null && tracked.f2 !== null) {
      const mapped = mapFormantsToIpa(tracked.f1, tracked.f2, tracked.f3, this.profile);
      ipaX = mapped.ipaX;
      ipaY = mapped.ipaY;
      nearestVowel = mapped.nearestVowel;
      rColorStrength = mapped.rColorStrength;
    }

    const rawDbRel = clamp(spec.dbFs - this.profile.baselineSpeakingDb, -45, 30);
    this.smoothedDbRel = this.smoothedDbRel + 0.35 * (rawDbRel - this.smoothedDbRel);

    const ringScore = isVoiced ? computeRingScore(spec.ringRatioDb, this.profile) : 0;
    const clarity = computeClarityComposite(
      spec.cpps,
      spec.h1MinusH2,
      dfDelta,
      this.profile,
    );

    return {
      t: Number.isFinite(timestampMs) ? timestampMs : 0,
      rms: spec.rms,
      dbFs: spec.dbFs,
      dbRel: clamp(this.smoothedDbRel, -45, 30),
      spectralFlux: this.lastFlux,
      f0: isVoiced && yin.f0 !== null && Number.isFinite(yin.f0) ? yin.f0 : null,
      voicingProb: yin.voicingProb,
      isVoiced,
      isSteadyVowel,
      isHighPitch,
      f1: tracked.f1,
      f2: tracked.f2,
      f3: tracked.f3,
      f4: tracked.f4,
      df,
      dfDelta,
      ipaX,
      ipaY,
      nearestVowel,
      rColorStrength,
      ringRatioDb: spec.ringRatioDb,
      ringScore,
      cpps: spec.cpps,
      h1MinusH2: spec.h1MinusH2,
      clarityAxis: isVoiced ? clarity.clarityAxis : 0,
      clarityZone: isVoiced ? clarity.clarityZone : 'clear',
      video,
    };
  }
}
