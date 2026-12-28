import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Mic,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { computeFormantDispersion } from '../audio/lpc';
import { playVowelExample } from '../audio/vowelSynth';
import {
  aggregateAnchorFrames,
  chooseAdaptiveLpcOrder,
  createDefaultProfile,
} from '../fusion/calibration';
import {
  clamp,
  type CalibrationProfile,
  type CalibrationVowelKey,
  type FormantAnchor,
  type FrameMetrics,
  type VisualBaseline,
  type VoicePresetId,
} from '../types/vocal';

interface CalibrationModalProps {
  open: boolean;
  initialProfile: CalibrationProfile;
  videoEnabled: boolean;
  latestFrameRef: React.RefObject<FrameMetrics | null>;
  latestRawFaceScaleRef: React.RefObject<number>;
  onEnsureMic: () => Promise<boolean>;
  onEnsureVideo: () => Promise<boolean>;
  onComplete: (profile: CalibrationProfile) => void;
  onSkipWithPreset: (preset: VoicePresetId) => void;
  onClose: () => void;
}

type AnchorKey = CalibrationVowelKey | 'yawn_a' | 'nay';

const ANCHOR_STEPS: Array<{
  key: AnchorKey;
  title: string;
  ipa: string;
  cue: string;
  example: string;
}> = [
  { key: 'i', title: 'High Front', ipa: '/i/', cue: 'Sustain "heed" comfortably', example: 'heed' },
  { key: 'æ', title: 'Low Front', ipa: '/æ/', cue: 'Sustain "had" with easy jaw', example: 'had' },
  { key: 'ɑ', title: 'Low Back', ipa: '/ɑ/', cue: 'Sustain open "hot"', example: 'hot' },
  { key: 'u', title: 'High Back', ipa: '/u/', cue: 'Sustain rounded "who\'d"', example: "who'd" },
  { key: 'ə', title: 'Neutral Center', ipa: '/ə/', cue: 'Relaxed "uh" as in sofa', example: 'sofa' },
  { key: 'ɜ˞', title: 'American R', ipa: '/ɜ˞/', cue: 'Sustain "bird" clearly', example: 'bird' },
  { key: 'yawn_a', title: 'Deep Yawn /ɑ/', ipa: 'yawn /ɑ/', cue: 'Start-of-yawn deep open "ahh"', example: 'yawn ah' },
  { key: 'nay', title: 'Bright Oral Ring', ipa: 'nay /eɪ/', cue: 'Forward bright "nay" ring', example: 'nay' },
];

const HOLD_TARGET_MS = 1400;

export function CalibrationModal({
  open,
  initialProfile,
  videoEnabled,
  latestFrameRef,
  latestRawFaceScaleRef,
  onEnsureMic,
  onEnsureVideo,
  onComplete,
  onSkipWithPreset,
  onClose,
}: CalibrationModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [step, setStep] = useState<'intro' | 'mic' | 'anchors' | 'video' | 'done'>('intro');
  const [preset, setPreset] = useState<VoicePresetId>(initialProfile.presetId);
  const [anchorIndex, setAnchorIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveDb, setLiveDb] = useState(-60);
  const [noiseFloor, setNoiseFloor] = useState(-54);
  const [capturedAnchors, setCapturedAnchors] = useState<
    Partial<Record<AnchorKey, FormantAnchor & { ringDb: number; dbFs: number; cpps: number; h1h2: number }>>
  >({});
  const [visualBaseline, setVisualBaseline] = useState<VisualBaseline | null>(
    initialProfile.visualBaseline,
  );
  const [isVoicedNow, setIsVoicedNow] = useState(false);

  const collectedRef = useRef<FrameMetrics[]>([]);
  const holdMsRef = useRef(0);
  const lastTickRef = useRef(0);
  const noiseSamplesRef = useRef<number[]>([]);
  const visualSamplesRef = useRef<Array<{ pitch: number; jaw: number; pucker: number; stretch: number; scale: number }>>([]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setStep('intro');
      setAnchorIndex(0);
      setProgress(0);
      setMicError(null);
      setCapturedAnchors({});
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const finishAnchor = (key: AnchorKey) => {
    const base = createDefaultProfile(preset);
    const fallback =
      key === 'yawn_a'
        ? base.vowels['ɑ']
        : key === 'nay'
          ? base.vowels['i']
          : base.vowels[key];
    const agg = aggregateAnchorFrames(collectedRef.current, fallback);
    const voiced = collectedRef.current.filter((f) => f.isVoiced);
    const src = voiced.length > 0 ? voiced : collectedRef.current;
    const avg = (arr: number[], fb: number) =>
      arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : fb;

    setCapturedAnchors((prev) => ({
      ...prev,
      [key]: {
        ...agg,
        ringDb: avg(src.map((f) => f.ringRatioDb), base.baselineRingRatioDb),
        dbFs: avg(src.map((f) => f.dbFs), -24),
        cpps: avg(src.map((f) => f.cpps), 8.5),
        h1h2: avg(src.map((f) => f.h1MinusH2), 2.5),
      },
    }));

    collectedRef.current = [];
    holdMsRef.current = 0;
    setProgress(0);

    if (anchorIndex + 1 < ANCHOR_STEPS.length) {
      setAnchorIndex(anchorIndex + 1);
    } else if (videoEnabled) {
      setStep('video');
    } else {
      setStep('done');
    }
  };

  // Live polling loop during mic check, anchor auto-capture, and visual anchor
  useEffect(() => {
    if (!open || (step !== 'mic' && step !== 'anchors' && step !== 'video')) {
      return;
    }

    lastTickRef.current = performance.now();
    holdMsRef.current = 0;
    collectedRef.current = [];
    noiseSamplesRef.current = [];
    visualSamplesRef.current = [];
    setProgress(0);

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(120, now - lastTickRef.current);
      lastTickRef.current = now;
      const frame = latestFrameRef.current;
      if (frame) {
        setLiveDb(frame.dbFs);
        setIsVoicedNow(frame.isVoiced);
      }

      if (step === 'mic') {
        if (frame) noiseSamplesRef.current.push(frame.dbFs);
        holdMsRef.current += dt;
        const pct = clamp(holdMsRef.current / 1400, 0, 1);
        setProgress(pct);
        if (holdMsRef.current >= 1400) {
          const sorted = [...noiseSamplesRef.current].sort((a, b) => a - b);
          const nf =
            sorted.length > 0
              ? clamp(sorted[Math.floor(sorted.length * 0.4)], -75, -30)
              : -54;
          setNoiseFloor(nf);
          setStep('anchors');
        }
      } else if (step === 'anchors') {
        const cur = ANCHOR_STEPS[anchorIndex];
        if (frame && frame.isVoiced && frame.dbFs > noiseFloor + 7) {
          collectedRef.current.push(frame);
          holdMsRef.current += dt;
          setProgress(clamp(holdMsRef.current / HOLD_TARGET_MS, 0, 1));
          if (holdMsRef.current >= HOLD_TARGET_MS) {
            finishAnchor(cur.key);
          }
        } else {
          // Gentle decay instead of harsh zero reset
          holdMsRef.current = Math.max(0, holdMsRef.current - dt * 0.35);
          setProgress(clamp(holdMsRef.current / HOLD_TARGET_MS, 0, 1));
        }
      } else if (step === 'video') {
        const v = frame?.video;
        if (v?.faceDetected) {
          visualSamplesRef.current.push({
            pitch: v.headPitchDeg,
            jaw: v.jawOpen,
            pucker: v.mouthPucker,
            stretch: v.mouthStretch,
            scale: latestRawFaceScaleRef.current || 0.35,
          });
          holdMsRef.current += dt;
          setProgress(clamp(holdMsRef.current / 1800, 0, 1));
          if (holdMsRef.current >= 1800) {
            const arr = visualSamplesRef.current;
            const mean = (fn: (x: (typeof arr)[number]) => number) =>
              arr.reduce((s, x) => s + fn(x), 0) / Math.max(1, arr.length);
            setVisualBaseline({
              headPitchDeg: mean((x) => x.pitch),
              jawOpen: mean((x) => x.jaw),
              mouthPucker: mean((x) => x.pucker),
              mouthStretch: mean((x) => x.stretch),
              faceScale: Math.max(0.1, mean((x) => x.scale)),
            });
            setStep('done');
          }
        }
      }
    }, 55);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, anchorIndex, noiseFloor]);

  const buildFinalProfile = (): CalibrationProfile => {
    const base = createDefaultProfile(preset);
    const vowelKeys: CalibrationVowelKey[] = ['i', 'æ', 'ɑ', 'u', 'ə', 'ɜ˞'];
    const vowels = { ...base.vowels };
    const f0s: number[] = [];

    for (const k of vowelKeys) {
      const cap = capturedAnchors[k];
      if (cap) {
        vowels[k] = { f1: cap.f1, f2: cap.f2, f3: cap.f3, f4: cap.f4, f0: cap.f0 };
        if (cap.f0 && cap.f0 > 60 && cap.f0 < 500) f0s.push(cap.f0);
      }
    }

    const baselineF0 =
      f0s.length > 0
        ? f0s.reduce((a, b) => a + b, 0) / f0s.length
        : base.baselineF0;
    const schwa = vowels['ə'];
    const baselineDf =
      computeFormantDispersion(schwa.f1, schwa.f2, schwa.f3, schwa.f4 ?? null) ??
      base.baselineDf;

    const yawnCap = capturedAnchors['yawn_a'];
    const yawnDf = yawnCap
      ? (computeFormantDispersion(
          yawnCap.f1,
          yawnCap.f2,
          yawnCap.f3,
          yawnCap.f4 ?? null,
        ) ?? baselineDf - 50)
      : baselineDf - 55;

    const nayCap = capturedAnchors['nay'];
    const baseSpeak = capturedAnchors['ə'] ?? capturedAnchors['ɑ'];

    return {
      version: 1,
      calibratedAt: Date.now(),
      isDefaultPreset: false,
      presetId: preset,
      noiseFloorDb: noiseFloor,
      baselineSpeakingDb: baseSpeak ? clamp(baseSpeak.dbFs, -46, -8) : -24,
      baselineF0,
      lpcOrder: chooseAdaptiveLpcOrder(baselineF0),
      vowels,
      baselineDf,
      yawnDf,
      yawnDeltaDf: clamp(yawnDf - baselineDf, -220, 40),
      baselineRingRatioDb: baseSpeak?.ringDb ?? base.baselineRingRatioDb,
      brightRingRatioDb: Math.max(
        (baseSpeak?.ringDb ?? base.baselineRingRatioDb) + 5,
        nayCap?.ringDb ?? base.brightRingRatioDb,
      ),
      baselineCpps: baseSpeak?.cpps ?? base.baselineCpps,
      baselineH1H2: baseSpeak?.h1h2 ?? base.baselineH1H2,
      visualBaseline,
    };
  };

  const handleStart = async () => {
    setMicError(null);
    const ok = await onEnsureMic();
    if (!ok) {
      setMicError(
        'Microphone access was denied. Enable mic permission in browser settings or skip with voice defaults.',
      );
      return;
    }
    setStep('mic');
  };

  const curAnchor = ANCHOR_STEPS[anchorIndex];
  const finalPreview = step === 'done' ? buildFinalProfile() : null;

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#f3efea]">
            Personal Vocal Calibration
          </h2>
          <p className="text-[11px] text-[#a8a29a]">
            {step === 'intro' && '~45 seconds · stored locally on your device'}
            {step === 'mic' && 'Step 1/3 · Room noise floor check'}
            {step === 'anchors' &&
              `Step 2/3 · Anchor ${anchorIndex + 1} of ${ANCHOR_STEPS.length}`}
            {step === 'video' && 'Step 3/3 · Neutral posture anchor'}
            {step === 'done' && 'Ready to practice'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close calibration"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#a8a29a] hover:bg-white/5 hover:text-[#f3efea]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {step === 'intro' && (
          <>
            <p className="text-xs leading-relaxed text-[#d6d0c7]">
              Vocal Lab maps your personal IPA vowel trapezoid, baseline larynx
              depth (Df), and 2–4 kHz oral ring directly in your browser. No
              audio ever leaves your device.
            </p>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-[#a8a29a]">
                Voice range preset (for adaptive LPC bounds):
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'low', label: 'Low', range: '85–155 Hz' },
                    { id: 'mid', label: 'Mid', range: '140–220 Hz' },
                    { id: 'high', label: 'High', range: '180–300 Hz' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    className={`rounded-xl border px-2 py-2 text-center transition-colors ${
                      preset === p.id
                        ? 'border-[#5ec29a]/60 bg-[#5ec29a]/15 text-[#f3efea]'
                        : 'border-white/10 bg-[#25292e]/60 text-[#a8a29a]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{p.label}</div>
                    <div className="font-mono-num text-[10px] opacity-80">
                      {p.range}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {micError && (
              <div
                role="alert"
                className="rounded-xl border border-[#e8715f]/40 bg-[#e8715f]/15 px-3 py-2 text-xs text-[#f3efea]"
              >
                {micError}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleStart}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#5ec29a] px-4 py-3 text-sm font-bold text-[#141618]"
              >
                <Mic className="h-4 w-4" />
                Start 45s Calibration
              </button>
              <button
                type="button"
                onClick={() => {
                  onSkipWithPreset(preset);
                  onClose();
                }}
                className="rounded-xl border border-white/15 bg-[#25292e] px-4 py-2.5 text-xs font-semibold text-[#f3efea] hover:bg-[#2d3238]"
              >
                Skip with {preset} voice defaults
              </button>
            </div>
          </>
        )}

        {step === 'mic' && (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#5ec29a]/15 text-[#5ec29a]">
              <Mic className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-base font-semibold">Stay quiet for a moment</h3>
              <p className="mt-1 text-xs text-[#a8a29a]">
                Measuring raw room noise floor (no noise suppression or AGC).
              </p>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#5ec29a] transition-[width] duration-75"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <p className="font-mono-num text-xs text-[#a8a29a]">
              Live input: {liveDb.toFixed(1)} dBFS
            </p>
          </div>
        )}

        {step === 'anchors' && (
          <div className="space-y-3 text-center">
            <div className="flex justify-center gap-1">
              {ANCHOR_STEPS.map((s, idx) => (
                <span
                  key={s.key}
                  className={`h-1.5 flex-1 rounded-full ${
                    idx < anchorIndex
                      ? 'bg-[#5ec29a]'
                      : idx === anchorIndex
                        ? 'bg-[#f2b45b]'
                        : 'bg-white/12'
                  }`}
                />
              ))}
            </div>

            <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
              <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="rgba(243,239,234,0.12)"
                  strokeWidth="6"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke={isVoicedNow ? '#5ec29a' : '#f2b45b'}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 44}
                  strokeDashoffset={2 * Math.PI * 44 * (1 - progress)}
                />
              </svg>
              <div>
                <div className="text-2xl font-bold text-[#f3efea]">
                  {curAnchor.ipa}
                </div>
                <div className="text-[11px] text-[#a8a29a]">
                  "{curAnchor.example}"
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold">{curAnchor.title}</h3>
              <p className="mt-0.5 text-xs text-[#a8a29a]">{curAnchor.cue}</p>
            </div>

            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => playVowelExample(curAnchor.key, preset)}
                className="flex items-center gap-1.5 rounded-xl bg-[#25292e] px-3 py-2 text-xs font-semibold text-[#f3efea] ring-1 ring-white/10"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#f2b45b]" />
                Hear Example
              </button>
              <button
                type="button"
                onClick={() => finishAnchor(curAnchor.key)}
                className="flex items-center gap-1.5 rounded-xl bg-[#5ec29a]/20 px-3 py-2 text-xs font-semibold text-[#5ec29a] ring-1 ring-[#5ec29a]/40"
              >
                <Check className="h-3.5 w-3.5" />
                Capture / Next
              </button>
              {anchorIndex > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    collectedRef.current = [];
                    holdMsRef.current = 0;
                    setProgress(0);
                    setAnchorIndex(anchorIndex - 1);
                  }}
                  className="flex items-center gap-1 rounded-xl bg-[#25292e] px-2.5 py-2 text-xs text-[#a8a29a] ring-1 ring-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Back
                </button>
              )}
            </div>
            <p className="text-[10px] text-[#76716a]">
              Auto-captures after 1.4 s of steady voice.
            </p>
          </div>
        )}

        {step === 'video' && (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f2b45b]/15 text-[#f2b45b]">
              <Camera className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-base font-semibold">Look straight ahead</h3>
              <p className="mt-1 text-xs text-[#a8a29a]">
                Relax jaw and lips for 2 seconds to set neutral head pitch and
                camera distance baseline.
              </p>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#f2b45b] transition-[width] duration-75"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => setStep('done')}
              className="rounded-xl bg-[#25292e] px-3 py-2 text-xs font-semibold text-[#a8a29a] ring-1 ring-white/10"
            >
              Skip posture anchor
            </button>
          </div>
        )}

        {step === 'done' && finalPreview && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-xl bg-[#5ec29a]/12 p-3 text-[#5ec29a] ring-1 ring-[#5ec29a]/35">
              <Check className="h-5 w-5 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold text-[#f3efea]">
                  Personal voice profile saved
                </p>
                <p className="text-[#d6d0c7]">
                  Adaptive LPC order {finalPreview.lpcOrder} tuned for your vocal
                  tract.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#25292e] p-2">
                <p className="text-[10px] text-[#a8a29a]">Base F0</p>
                <p className="font-mono-num text-sm font-semibold">
                  {Math.round(finalPreview.baselineF0)} Hz
                </p>
              </div>
              <div className="rounded-xl bg-[#25292e] p-2">
                <p className="text-[10px] text-[#a8a29a]">Base Df</p>
                <p className="font-mono-num text-sm font-semibold">
                  {Math.round(finalPreview.baselineDf)} Hz
                </p>
              </div>
              <div className="rounded-xl bg-[#25292e] p-2">
                <p className="text-[10px] text-[#a8a29a]">Noise Floor</p>
                <p className="font-mono-num text-sm font-semibold">
                  {Math.round(finalPreview.noiseFloorDb)} dB
                </p>
              </div>
            </div>

            {!videoEnabled && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await onEnsureVideo();
                  if (ok) setStep('video');
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#25292e] px-3 py-2 text-xs font-semibold text-[#f3efea]"
              >
                <Camera className="h-3.5 w-3.5 text-[#f2b45b]" />
                Optional: Capture Neutral Posture Anchor
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onComplete(finalPreview);
                onClose();
              }}
              className="w-full rounded-xl bg-[#5ec29a] px-4 py-3 text-sm font-bold text-[#141618]"
            >
              Save &amp; Start Practicing
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
