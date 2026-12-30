import { AlertTriangle, CheckCircle2, HelpCircle, Info } from 'lucide-react';
import { hzToNoteLabel } from '../audio/vowelMap';
import type { HelpTopicId } from '../data/glossary';
import {
  clamp,
  safeNum,
  type CoachingCue,
  type FrameMetrics,
  type TrainingMode,
} from '../types/vocal';

interface TelemetryStripProps {
  mode: TrainingMode;
  frame: FrameMetrics | null;
  cue: CoachingCue;
  onExplain: (topic: HelpTopicId) => void;
}

export function TelemetryStrip({
  mode,
  frame,
  cue,
  onExplain,
}: TelemetryStripProps) {
  const voiced = Boolean(frame?.isVoiced);
  const dfDelta = safeNum(frame?.dfDelta, 0);
  const df = frame?.df ?? null;
  const f1 = frame?.f1 ?? null;
  const f2 = frame?.f2 ?? null;
  const f3 = frame?.f3 ?? null;
  const dbRel = safeNum(frame?.dbRel, -30);
  const ringScore = clamp(safeNum(frame?.ringScore, 0), 0, 100);
  const ringRatioDb = safeNum(frame?.ringRatioDb, -20);
  const cpps = safeNum(frame?.cpps, 0);
  const h1h2 = safeNum(frame?.h1MinusH2, 0);
  const clarityAxis = clamp(safeNum(frame?.clarityAxis, 0), -1, 1);
  const f0 = frame?.f0 ?? null;
  const video = frame?.video ?? null;

  // Centered depth bar: 0% = deep (-120 Hz), 50% = baseline, 100% = high (+120 Hz)
  const depthPct = clamp(50 + (dfDelta / 120) * 50, 4, 96);
  const dbPct = clamp(((dbRel + 16) / 30) * 100, 0, 100);
  const clarityPct = clamp(50 + clarityAxis * 46, 4, 96);

  const badgeTone =
    cue.severity === 'optimal'
      ? 'border-[#5ec29a]/40 bg-[#5ec29a]/12 text-[#5ec29a]'
      : cue.severity === 'caution'
        ? 'border-[#f2b45b]/45 bg-[#f2b45b]/12 text-[#f2b45b]'
        : 'border-white/10 bg-[#1d2024] text-[#a8a29a]';

  const cardBtnCls =
    'studio-panel flex flex-col justify-between rounded-xl px-2 py-1.5 text-left transition active:scale-[0.98] hover:border-white/20';

  return (
    <section className="shrink-0 space-y-1.5" aria-label="Live telemetry gauges">
      <div className="grid grid-cols-3 gap-1.5">
        {mode === 'deep' && (
          <>
            <button
              type="button"
              onClick={() => onExplain('throat-depth')}
              className={cardBtnCls}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                  <span className="truncate">Throat Depth</span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
                </span>
                <span
                  className={`font-mono-num shrink-0 text-[11px] font-semibold ${
                    voiced && dfDelta <= -18
                      ? 'text-[#5ec29a]'
                      : voiced && dfDelta >= 38
                        ? 'text-[#e8715f]'
                        : 'text-[#f3efea]'
                  }`}
                >
                  {voiced && frame?.dfDelta !== null
                    ? `${dfDelta > 0 ? '+' : ''}${Math.round(dfDelta)}`
                    : '—'}
                </span>
              </div>
              <div className="relative mt-1.5 h-2 w-full rounded-full bg-white/10">
                <div className="absolute left-1/2 top-0 h-full w-px bg-white/30" />
                <div
                  className="absolute top-1/2 h-3 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm transition-[left] duration-75"
                  style={{
                    left: `${voiced ? depthPct : 50}%`,
                    backgroundColor:
                      voiced && dfDelta <= -18
                        ? '#5ec29a'
                        : voiced && dfDelta >= 38
                          ? '#e8715f'
                          : '#f2b45b',
                  }}
                />
              </div>
              <div className="mt-1 flex w-full justify-between text-[8px] text-[#76716a]">
                <span>Deep</span>
                <span>Base</span>
                <span>High</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onExplain('formants')}
              className={cardBtnCls}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                  <span className="truncate">Vowel Shape</span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
                </span>
                <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[#5ec29a]">
                  {voiced && frame?.nearestVowel ? `/${frame.nearestVowel}/` : '—'}
                </span>
              </div>
              <div className="font-mono-num mt-1 w-full space-y-0.5 text-[9.5px] leading-tight text-[#f3efea]">
                <div className="flex justify-between">
                  <span className="text-[#76716a]">F1 / F2</span>
                  <span>
                    {f1 ? Math.round(f1) : '—'}/{f2 ? Math.round(f2) : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#76716a]">F3</span>
                  <span
                    className={
                      safeNum(frame?.rColorStrength, 0) >= 0.45
                        ? 'text-[#f2b45b]'
                        : ''
                    }
                  >
                    {f3 ? `${Math.round(f3)} Hz` : '—'}
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onExplain(video ? 'lip-check' : 'throat-depth')}
              className={cardBtnCls}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                  <span className="truncate">
                    {video ? 'Lip Rounding' : 'Throat Space'}
                  </span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
                </span>
                <span className="font-mono-num shrink-0 text-[10px] font-semibold text-[#f3efea]">
                  {video
                    ? video.mouthPuckerDelta >= 0.22
                      ? 'Puckered'
                      : 'Neutral'
                    : df
                      ? `${Math.round(df)}`
                      : '—'}
                </span>
              </div>
              {video ? (
                <div className="mt-1.5 w-full">
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-[width] duration-75"
                      style={{
                        width: `${clamp(video.mouthPucker * 100, 0, 100)}%`,
                        backgroundColor:
                          video.mouthPuckerDelta >= 0.22 ? '#f2b45b' : '#5ec29a',
                      }}
                    />
                  </div>
                  <p className="mt-1 text-[8px] text-[#76716a]">
                    {video.mouthPuckerDelta >= 0.22
                      ? 'Relax lips'
                      : 'Lips relaxed'}
                  </p>
                </div>
              ) : (
                <p className="font-mono-num mt-1.5 text-[9.5px] leading-tight text-[#a8a29a]">
                  Avg {df ? `${Math.round(df)} Hz` : '—'}
                </p>
              )}
            </button>
          </>
        )}

        {mode === 'projection' && (
          <>
            <button
              type="button"
              onClick={() => onExplain('loudness')}
              className={cardBtnCls}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                  <span className="truncate">Loudness</span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
                </span>
                <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[#f3efea]">
                  {voiced ? `${dbRel >= 0 ? '+' : ''}${dbRel.toFixed(1)}` : '—'}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#5ec29a] transition-[width] duration-75"
                  style={{ width: `${voiced ? dbPct : 0}%` }}
                />
              </div>
              <p className="mt-1 text-[8px] text-[#76716a]">vs normal (dB)</p>
            </button>

            <button
              type="button"
              onClick={() => onExplain('forward-carry')}
              className={cardBtnCls}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                  <span className="truncate">Forward Carry</span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
                </span>
                <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[#f2b45b]">
                  {voiced ? `${Math.round(ringScore)}%` : '—'}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#f2b45b] transition-[width] duration-75"
                  style={{ width: `${voiced ? ringScore : 0}%` }}
                />
              </div>
              <p className="font-mono-num mt-1 text-[8px] text-[#76716a]">
                {voiced ? `${ringRatioDb.toFixed(1)} dB` : '2–4 kHz ring'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onExplain('tension-risk')}
              className={cardBtnCls}
            >
              <span className="flex items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                <span className="truncate">Tension Risk</span>
                <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
              </span>
              <span
                className={`mt-1 inline-flex w-fit rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  cue.riskLevel === 'elevated'
                    ? 'bg-[#e8715f]/20 text-[#e8715f]'
                    : cue.riskLevel === 'moderate'
                      ? 'bg-[#f2b45b]/20 text-[#f2b45b]'
                      : 'bg-[#5ec29a]/15 text-[#5ec29a]'
                }`}
              >
                {cue.riskLevel === 'elevated'
                  ? 'Elevated'
                  : cue.riskLevel === 'moderate'
                    ? 'Moderate'
                    : 'Low'}
              </span>
              <p className="font-mono-num mt-0.5 text-[8px] text-[#76716a]">
                Throat {voiced && frame?.dfDelta !== null ? `${dfDelta > 0 ? '+' : ''}${Math.round(dfDelta)}` : '—'}
              </p>
            </button>
          </>
        )}

        {mode === 'clarity' && (
          <>
            <button
              type="button"
              onClick={() => onExplain('pitch')}
              className={cardBtnCls}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                  <span className="truncate">Pitch</span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
                </span>
                <span className="font-mono-num shrink-0 text-[11px] font-bold text-[#5ec29a]">
                  {hzToNoteLabel(f0)}
                </span>
              </div>
              <p className="font-mono-num mt-1 text-[13px] font-semibold leading-tight text-[#f3efea]">
                {f0 ? `${Math.round(f0)} Hz` : '—'}
              </p>
              <p className="text-[8px] text-[#76716a]">
                {frame?.isHighPitch ? '>350 Hz clarity' : 'Speaking range'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onExplain('tone-clarity')}
              className={cardBtnCls}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                  <span className="truncate">Tone Clarity</span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
                </span>
                <span className="font-mono-num shrink-0 text-[10px] font-semibold text-[#f3efea]">
                  {voiced ? `${cpps.toFixed(1)}` : '—'}
                </span>
              </div>
              <div className="relative mt-1.5 h-2 w-full rounded-full bg-white/10">
                <div className="absolute inset-y-0 left-1/3 right-1/3 bg-[#5ec29a]/25" />
                <div
                  className="absolute top-1/2 h-3 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm transition-[left] duration-75"
                  style={{
                    left: `${voiced ? clarityPct : 50}%`,
                    backgroundColor:
                      frame?.clarityZone === 'clear'
                        ? '#5ec29a'
                        : frame?.clarityZone === 'pressed'
                          ? '#e8715f'
                          : '#7fa7b8',
                  }}
                />
              </div>
              <div className="mt-1 flex w-full justify-between text-[7.5px] text-[#76716a]">
                <span>Breathy</span>
                <span>Clear</span>
                <span>Pressed</span>
              </div>
              <p className="font-mono-num sr-only">H1-H2 {h1h2.toFixed(1)} dB</p>
            </button>

            <button
              type="button"
              onClick={() => onExplain(video ? 'chin-angle' : 'throat-depth')}
              className={cardBtnCls}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#a8a29a]">
                  <span className="truncate">
                    {video ? 'Chin Angle' : 'Throat Lift'}
                  </span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-55" />
                </span>
                <span
                  className={`font-mono-num shrink-0 text-[11px] font-semibold ${
                    (video && video.headPitchDeltaDeg > 8) || dfDelta > 45
                      ? 'text-[#f2b45b]'
                      : 'text-[#5ec29a]'
                  }`}
                >
                  {video
                    ? `${video.headPitchDeltaDeg >= 0 ? '+' : ''}${Math.round(video.headPitchDeltaDeg)}°`
                    : voiced && frame?.dfDelta !== null
                      ? `${dfDelta > 0 ? '+' : ''}${Math.round(dfDelta)}`
                      : '—'}
                </span>
              </div>
              <p className="font-mono-num mt-1 text-[8.5px] text-[#a8a29a]">
                Tilt: {voiced ? `${h1h2.toFixed(1)} dB` : '—'}
              </p>
              <p className="text-[8px] text-[#76716a]">
                {video
                  ? video.headPitchDeltaDeg > 8
                    ? 'Level chin'
                    : 'Head level'
                  : voiced && dfDelta > 45
                    ? 'Rising throat'
                    : 'Steady throat'}
              </p>
            </button>
          </>
        )}
      </div>

      {/* Multimodal coaching banner (non-clinical wording) */}
      <div
        role="status"
        aria-live="polite"
        className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${badgeTone}`}
      >
        {cue.severity === 'optimal' ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        ) : cue.severity === 'caution' ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Info className="h-3.5 w-3.5 shrink-0" />
        )}
        <div className="min-w-0 flex-1 leading-tight">
          <span className="font-semibold text-[#f3efea]">{cue.title}: </span>
          <span className="text-[#d6d0c7]">{cue.detail}</span>
        </div>
      </div>
    </section>
  );
}
