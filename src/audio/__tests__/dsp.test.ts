import { createDefaultProfile } from '../../fusion/calibration';
import { VocalFrameAnalyzer } from '../analyzer';
import { computeClarityComposite, computeSpectralMetrics } from '../clarity';
import { hammingWindow } from '../fft';
import { computeFormantDispersion, extractFormants } from '../lpc';
import { downsampleTo11025, preEmphasis, TARGET_LPC_SAMPLE_RATE } from '../resample';
import { hzToNoteLabel, mapFormantsToIpa } from '../vowelMap';
import { estimatePitchYIN } from '../yin';
import { synthesizeNoise, synthesizeVowel } from './synthSignal';

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[s.length >> 1];
}

function measureVowelFormants(
  f0: number,
  targets: [number, number, number, number],
  order: 10 | 12 = 12,
  preset: 'low' | 'mid' | 'high' = 'mid',
) {
  const pcm48k = synthesizeVowel({
    f0,
    formants: [
      { freq: targets[0], bw: 70 },
      { freq: targets[1], bw: 90 },
      { freq: targets[2], bw: 120 },
      { freq: targets[3], bw: 160 },
    ],
    durationSec: 0.35,
    sampleRate: 48000,
  });
  const ds = downsampleTo11025(pcm48k, 48000, TARGET_LPC_SAMPLE_RATE);
  const preAll = preEmphasis(ds, 0.97);
  const f1s: number[] = [];
  const f2s: number[] = [];
  const f3s: number[] = [];

  for (let start = 400; start + 320 < preAll.length; start += 220) {
    const slice = preAll.subarray(start, start + 320);
    const w = hammingWindow(slice.length);
    const winFrame = new Float32Array(slice.length);
    for (let i = 0; i < slice.length; i++) winFrame[i] = slice[i] * w[i];
    const res = extractFormants(winFrame, order, TARGET_LPC_SAMPLE_RATE, preset);
    if (res.f1 !== null) f1s.push(res.f1);
    if (res.f2 !== null) f2s.push(res.f2);
    if (res.f3 !== null) f3s.push(res.f3);
  }

  return {
    f1: median(f1s),
    f2: median(f2s),
    f3: median(f3s),
  };
}

describe('YIN pitch estimation', () => {
  it.each([100, 150, 240, 420])('estimates F0=%i Hz within ±2%%', (targetF0) => {
    const pcm48k = synthesizeVowel({
      f0: targetF0,
      formants: [
        { freq: 500, bw: 70 },
        { freq: 1500, bw: 100 },
        { freq: 2500, bw: 130 },
        { freq: 3500, bw: 170 },
      ],
      durationSec: 0.25,
      sampleRate: 48000,
    });
    const ds = downsampleTo11025(pcm48k, 48000);
    const res = estimatePitchYIN(ds.subarray(300, 812), TARGET_LPC_SAMPLE_RATE);
    expect(res.f0).not.toBeNull();
    expect(res.voicingProb).toBeGreaterThan(0.75);
    const errPct = Math.abs((res.f0 as number) - targetF0) / targetF0;
    expect(errPct).toBeLessThanOrEqual(0.02);
  });

  it('converts Hz to musical note labels accurately', () => {
    expect(hzToNoteLabel(440)).toBe('A4');
    expect(hzToNoteLabel(261.63)).toBe('C4');
    expect(hzToNoteLabel(null)).toBe('—');
  });
});

describe('Burg LPC formant accuracy & r-coloring', () => {
  const cases: Array<{
    name: string;
    f0: number;
    targets: [number, number, number, number];
    order: 10 | 12;
    preset: 'low' | 'mid' | 'high';
  }> = [
    { name: '/i/', f0: 130, targets: [280, 2250, 2900, 3550], order: 12, preset: 'low' },
    { name: '/æ/', f0: 130, targets: [680, 1720, 2450, 3450], order: 12, preset: 'mid' },
    { name: '/ɑ/', f0: 125, targets: [750, 1120, 2500, 3500], order: 12, preset: 'low' },
    { name: '/u/', f0: 115, targets: [320, 880, 2250, 3400], order: 12, preset: 'low' },
    { name: '/ɜ˞/', f0: 130, targets: [490, 1350, 1690, 3380], order: 12, preset: 'mid' },
  ];

  it.each(cases)(
    'tracks F1/F2/F3 within <=10%% for synthetic $name',
    ({ f0, targets, order, preset }) => {
      const est = measureVowelFormants(f0, targets, order, preset);
      expect(Math.abs(est.f1 - targets[0]) / targets[0]).toBeLessThanOrEqual(0.1);
      expect(Math.abs(est.f2 - targets[1]) / targets[1]).toBeLessThanOrEqual(0.1);
      expect(Math.abs(est.f3 - targets[2]) / targets[2]).toBeLessThanOrEqual(0.1);
    },
  );

  it('triggers r-coloring strength for /ɜ˞/ but not neutral /ə/', () => {
    const profile = createDefaultProfile('low');
    const rMap = mapFormantsToIpa(490, 1350, 1690, profile);
    const schwaMap = mapFormantsToIpa(500, 1400, 2450, profile);
    expect(rMap.rColorStrength).toBeGreaterThan(0.6);
    expect(schwaMap.rColorStrength).toBeLessThan(0.2);
  });

  it('decreases Formant Dispersion Df when formants drop (lowered larynx)', () => {
    const neutral = computeFormantDispersion(500, 1400, 2450, 3400);
    const lowered = computeFormantDispersion(465, 1310, 2290, 3180);
    expect(neutral).not.toBeNull();
    expect(lowered).not.toBeNull();
    expect((lowered as number) - (neutral as number)).toBeLessThan(-35);
  });
});

describe('Oral ring ratio, CPPS & H1-H2 clarity', () => {
  it('detects higher 2-4 kHz ring ratio when oral ring is boosted', () => {
    const base = synthesizeVowel({
      f0: 150,
      formants: [
        { freq: 520, bw: 75 },
        { freq: 1500, bw: 100 },
        { freq: 2550, bw: 130 },
        { freq: 3550, bw: 180 },
      ],
      durationSec: 0.2,
    });
    const ringed = synthesizeVowel({
      f0: 150,
      formants: [
        { freq: 520, bw: 75 },
        { freq: 1500, bw: 100 },
        { freq: 2550, bw: 130 },
        { freq: 3550, bw: 180 },
      ],
      ringBoostDb: 12,
      durationSec: 0.2,
    });
    const mBase = computeSpectralMetrics(base.subarray(2000, 4048), 48000, null, 150, []);
    const mRing = computeSpectralMetrics(ringed.subarray(2000, 4048), 48000, null, 150, []);
    expect(mRing.ringRatioDb).toBeGreaterThan(mBase.ringRatioDb + 3);
  });

  it('produces higher CPPS on clear periodic vowel than breathy noisy vowel', () => {
    const clear = synthesizeVowel({
      f0: 220,
      formants: [
        { freq: 520, bw: 75 },
        { freq: 1650, bw: 100 },
        { freq: 2650, bw: 130 },
        { freq: 3650, bw: 180 },
      ],
      aspirationNoise: 0.002,
      tilt: 0.85,
      durationSec: 0.25,
    });
    const breathy = synthesizeVowel({
      f0: 220,
      formants: [
        { freq: 520, bw: 130 },
        { freq: 1650, bw: 150 },
        { freq: 2650, bw: 180 },
        { freq: 3650, bw: 220 },
      ],
      aspirationNoise: 0.25,
      tilt: 0.96,
      durationSec: 0.25,
    });

    const histClear: Float32Array[] = [];
    const histBreathy: Float32Array[] = [];
    let cppsClear = 0;
    let cppsBreathy = 0;
    for (let s = 0; s + 2048 < clear.length; s += 1024) {
      cppsClear = computeSpectralMetrics(clear.subarray(s, s + 2048), 48000, null, 220, histClear).cpps;
      cppsBreathy = computeSpectralMetrics(breathy.subarray(s, s + 2048), 48000, null, 220, histBreathy).cpps;
    }
    expect(cppsClear).toBeGreaterThan(cppsBreathy + 1.2);
  });

  it('separates breathy < clear < pressed on composite clarity axis', () => {
    const prof = { baselineCpps: 9, baselineH1H2: 3 };
    const breathy = computeClarityComposite(3.5, 9, 0, prof);
    const clear = computeClarityComposite(10, 2.5, 0, prof);
    const pressed = computeClarityComposite(10.5, -6, 65, prof);

    expect(breathy.clarityZone).toBe('breathy');
    expect(clear.clarityZone).toBe('clear');
    expect(pressed.clarityZone).toBe('pressed');
    expect(breathy.clarityAxis).toBeLessThan(clear.clarityAxis);
    expect(clear.clarityAxis).toBeLessThan(pressed.clarityAxis);
  });
});

describe('Analyzer gating, high-pitch guardrail & NaN safety', () => {
  it('rejects unvoiced fricative noise from steady vowel plotting', () => {
    const profile = createDefaultProfile('mid');
    const analyzer = new VocalFrameAnalyzer(48000, profile);
    const noise = synthesizeNoise(0.25, 48000, 0.25);

    let last = analyzer.analyze(noise.subarray(0, 1024), 0);
    for (let i = 1024; i + 1024 <= noise.length; i += 1024) {
      last = analyzer.analyze(noise.subarray(i, i + 1024), (i / 48000) * 1000);
    }
    expect(last.isVoiced).toBe(false);
    expect(last.isSteadyVowel).toBe(false);
    expect(last.ipaX).toBeNull();
  });

  it('activates >350 Hz high-pitch guardrail and locks IPA coordinates', () => {
    const profile = createDefaultProfile('high');
    const analyzer = new VocalFrameAnalyzer(48000, profile);
    const highNote = synthesizeVowel({
      f0: 440,
      formants: [
        { freq: 450, bw: 80 },
        { freq: 1850, bw: 110 },
        { freq: 2900, bw: 140 },
        { freq: 3900, bw: 180 },
      ],
      durationSec: 0.25,
    });
    let sawHighPitch = false;
    for (let i = 0; i + 1024 <= highNote.length; i += 1024) {
      const f = analyzer.analyze(highNote.subarray(i, i + 1024), (i / 48000) * 1000);
      if (f.isHighPitch) {
        sawHighPitch = true;
        expect(f.ipaX).toBeNull();
        expect(f.ipaY).toBeNull();
      }
    }
    expect(sawHighPitch).toBe(true);
  });

  it('produces zero NaN/Infinity on silence, DC offset, impulse, and NaN chunks', () => {
    const profile = createDefaultProfile('mid');
    const analyzer = new VocalFrameAnalyzer(48000, profile);
    const weirdChunks = [
      new Float32Array(1024), // silence
      new Float32Array(1024).fill(0.95), // DC offset
      new Float32Array(1024).fill(Number.NaN), // corrupted input
    ];
    const impulse = new Float32Array(1024);
    impulse[0] = 1;
    weirdChunks.push(impulse);

    for (let idx = 0; idx < weirdChunks.length; idx++) {
      const f = analyzer.analyze(weirdChunks[idx], idx * 25);
      expect(Number.isFinite(f.rms)).toBe(true);
      expect(Number.isFinite(f.dbFs)).toBe(true);
      expect(Number.isFinite(f.dbRel)).toBe(true);
      expect(Number.isFinite(f.ringRatioDb)).toBe(true);
      expect(Number.isFinite(f.ringScore)).toBe(true);
      expect(Number.isFinite(f.cpps)).toBe(true);
      expect(Number.isFinite(f.clarityAxis)).toBe(true);
    }
  });
});
