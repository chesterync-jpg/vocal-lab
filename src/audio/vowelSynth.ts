import type { CalibrationVowelKey, VoicePresetId } from '../types/vocal';

const SYNTH_FORMANTS: Record<
  CalibrationVowelKey | 'yawn_a' | 'nay',
  { f1: number; f2: number; f3: number; bright?: boolean }
> = {
  'i': { f1: 290, f2: 2400, f3: 3050 },
  'æ': { f1: 720, f2: 1800, f3: 2520 },
  'ɑ': { f1: 760, f2: 1120, f3: 2520 },
  'u': { f1: 320, f2: 880, f3: 2350 },
  'ə': { f1: 520, f2: 1480, f3: 2520 },
  'ɜ˞': { f1: 495, f2: 1380, f3: 1720 },
  'yawn_a': { f1: 690, f2: 1020, f3: 2280 },
  'nay': { f1: 440, f2: 2250, f3: 2900, bright: true },
};

let synthCtx: AudioContext | null = null;

/**
 * Plays a gentle 1.1s formant-synthesized vocal reference tone during
 * calibration so users can hear the target resonance quality.
 */
export function playVowelExample(
  key: CalibrationVowelKey | 'yawn_a' | 'nay',
  presetId: VoicePresetId = 'mid',
): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  if (!synthCtx || synthCtx.state === 'closed') {
    synthCtx = new AudioCtx();
  }
  if (synthCtx.state === 'suspended') {
    void synthCtx.resume();
  }

  const ctx = synthCtx;
  const now = ctx.currentTime;
  const dur = 1.15;
  const scale = presetId === 'low' ? 0.92 : presetId === 'high' ? 1.12 : 1.0;
  const baseF0 = presetId === 'low' ? 120 : presetId === 'high' ? 225 : 170;
  const spec = SYNTH_FORMANTS[key];

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(baseF0, now);
  if (key === 'yawn_a') {
    osc.frequency.exponentialRampToValueAtTime(baseF0 * 0.88, now + dur * 0.85);
  }

  // Gentle vibrato for warmth
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 5.2;
  lfoGain.gain.value = 2.0;
  lfo.connect(lfoGain).connect(osc.frequency);

  // Soft amplitude envelope
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(0.18, now + 0.12);
  master.gain.setValueAtTime(0.16, now + dur - 0.25);
  master.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  // 3 parallel bandpass formant resonators
  const formants = [
    { f: spec.f1 * scale, q: 7, g: 1.0 },
    { f: spec.f2 * scale, q: 9, g: spec.bright ? 0.85 : 0.65 },
    { f: spec.f3 * scale, q: 11, g: spec.bright ? 0.6 : key === 'ɜ˞' ? 0.55 : 0.3 },
  ];

  for (const fm of formants) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(fm.f, now);
    bp.Q.setValueAtTime(fm.q, now);
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(fm.g, now);
    osc.connect(bp).connect(fg).connect(master);
  }

  master.connect(ctx.destination);
  osc.start(now);
  lfo.start(now);
  osc.stop(now + dur + 0.05);
  lfo.stop(now + dur + 0.05);
}
