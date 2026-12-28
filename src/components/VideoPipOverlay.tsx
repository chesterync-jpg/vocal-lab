import { Maximize2, Minimize2 } from 'lucide-react';
import { clamp, safeNum, type VideoMetrics } from '../types/vocal';

interface VideoPipOverlayProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  metrics: VideoMetrics | null;
  replaySnapshotUrl: string | null;
  isReplaying: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
}

export function VideoPipOverlay({
  videoRef,
  metrics,
  replaySnapshotUrl,
  isReplaying,
  expanded,
  onToggleExpand,
}: VideoPipOverlayProps) {
  const pitchDelta = safeNum(metrics?.headPitchDeltaDeg, 0);
  const chinUp = pitchDelta > 8;
  const jawPct = clamp(safeNum(metrics?.jawOpen, 0) * 100, 0, 100);
  const puckerPct = clamp(safeNum(metrics?.mouthPucker, 0) * 100, 0, 100);
  const stretchPct = clamp(safeNum(metrics?.mouthStretch, 0) * 100, 0, 100);
  const distanceWarn = metrics?.distanceWarning ?? 'ok';

  return (
    <div
      className={`studio-panel relative overflow-hidden rounded-2xl ${
        expanded ? 'h-full w-full' : 'h-[126px] w-[96px] shadow-xl ring-1 ring-white/15 sm:h-[148px] sm:w-[114px]'
      }`}
    >
      {/* Live webcam stream (always mounted in video mode so ref stays valid) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`h-full w-full object-cover scale-x-[-1] ${
          isReplaying && replaySnapshotUrl ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Synchronized frame snapshot during Replay / Scrub */}
      {isReplaying && replaySnapshotUrl && (
        <img
          src={replaySnapshotUrl}
          alt="Recorded posture frame"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}

      {/* Lightweight SVG head-pitch HUD overlay */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Reference horizon line */}
        <line
          x1="12"
          y1="38"
          x2="88"
          y2="38"
          stroke={chinUp ? '#f2b45b' : '#5ec29a'}
          strokeWidth={chinUp ? '1.8' : '1.1'}
          strokeDasharray="3 3"
          strokeOpacity="0.85"
        />
        {/* Tilted pitch indicator */}
        <line
          x1="22"
          y1={clamp(38 - pitchDelta * 0.65, 16, 62)}
          x2="78"
          y2={clamp(38 - pitchDelta * 0.65, 16, 62)}
          stroke={chinUp ? '#f2b45b' : '#f3efea'}
          strokeWidth="1.6"
          strokeOpacity="0.85"
        />
      </svg>

      {/* Expand / Swap toggle */}
      <button
        type="button"
        onClick={onToggleExpand}
        aria-label={expanded ? 'Collapse video to PiP' : 'Expand video view'}
        className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-lg bg-[#141618]/75 text-[#f3efea] backdrop-blur-sm hover:bg-[#141618]"
      >
        {expanded ? (
          <Minimize2 className="h-3.5 w-3.5" />
        ) : (
          <Maximize2 className="h-3.5 w-3.5" />
        )}
      </button>

      {/* Pitch readout chip */}
      <span
        className={`font-mono-num absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[9px] font-semibold backdrop-blur-sm ${
          chinUp
            ? 'bg-[#f2b45b]/85 text-[#141618]'
            : 'bg-[#141618]/70 text-[#f3efea]'
        }`}
      >
        {pitchDelta >= 0 ? '+' : ''}
        {Math.round(pitchDelta)}°
      </span>

      {/* Distance warning banner */}
      {distanceWarn !== 'ok' && (
        <div
          role="alert"
          className="absolute inset-x-1 top-8 rounded-md bg-[#e8715f]/90 px-1.5 py-0.5 text-center text-[9px] font-bold leading-tight text-[#141618]"
        >
          {distanceWarn === 'too_close' ? 'Too close to mic' : 'Too far from mic'}
        </div>
      )}

      {/* Mini lip & jaw bars */}
      <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 space-y-0.5 rounded-lg bg-[#141618]/75 p-1 backdrop-blur-sm">
        {[
          { label: 'Jaw', pct: jawPct, color: '#5ec29a' },
          { label: 'Puk', pct: puckerPct, color: puckerPct > 30 ? '#f2b45b' : '#7fa7b8' },
          ...(expanded
            ? [{ label: 'Spr', pct: stretchPct, color: '#f3efea' }]
            : []),
        ].map((bar) => (
          <div key={bar.label} className="flex items-center gap-1">
            <span className="w-6 text-[8px] font-semibold uppercase text-[#a8a29a]">
              {bar.label}
            </span>
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full transition-[width] duration-75"
                style={{ width: `${bar.pct}%`, backgroundColor: bar.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
