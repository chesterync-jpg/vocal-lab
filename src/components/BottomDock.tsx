import { useRef } from 'react';
import {
  Ghost,
  Mic,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import type { HelpTopicId } from '../data/glossary';
import { clamp, type TakeRecord } from '../types/vocal';

interface BottomDockProps {
  isRecording: boolean;
  recordingElapsedSec: number;
  selectedTake: TakeRecord | null;
  takes: TakeRecord[];
  isPlaying: boolean;
  scrubTimeSec: number;
  showGhost: boolean;
  ghostTakeId: string | null;
  pinnedGhostId: string | null;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onSelectTake: (id: string) => void;
  onExitReplay: () => void;
  onTogglePlay: () => void;
  onScrub: (sec: number) => void;
  onToggleGhost: () => void;
  onTogglePinGhost: (id: string) => void;
  onExplain: (topic: HelpTopicId) => void;
}

function topicForFlag(flag: string): HelpTopicId {
  const f = flag.toLowerCase();
  if (f.includes('tension')) return 'tension-risk';
  if (f.includes('chin')) return 'chin-angle';
  if (f.includes('lip')) return 'lip-check';
  if (f.includes('pitch')) return 'pitch';
  if (f.includes('distance')) return 'lip-check';
  return 'tone-clarity';
}

export function BottomDock({
  isRecording,
  recordingElapsedSec,
  selectedTake,
  takes,
  isPlaying,
  scrubTimeSec,
  showGhost,
  ghostTakeId,
  pinnedGhostId,
  onStartRecording,
  onStopRecording,
  onSelectTake,
  onExitReplay,
  onTogglePlay,
  onScrub,
  onToggleGhost,
  onTogglePinGhost,
  onExplain,
}: BottomDockProps) {
  const pressStartRef = useRef<number | null>(null);
  const startedOnDownRef = useRef(false);

  // Dual thumb gesture: Tap toggles Start/Stop; Press-and-Hold (>=350ms) stops on release
  const handleRecPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pressStartRef.current = performance.now();
    if (!isRecording) {
      startedOnDownRef.current = true;
      onStartRecording();
    } else {
      startedOnDownRef.current = false;
    }
  };

  const handleRecPointerUp = () => {
    const start = pressStartRef.current;
    pressStartRef.current = null;
    if (start === null) return;
    const heldMs = performance.now() - start;

    if (startedOnDownRef.current) {
      if (heldMs >= 350) {
        onStopRecording();
      }
      // Short tap leaves recording running hands-free until next tap
    } else if (isRecording) {
      onStopRecording();
    }
    startedOnDownRef.current = false;
  };

  const handleRecPointerCancel = () => {
    pressStartRef.current = null;
    startedOnDownRef.current = false;
  };

  // Replay / Scrub adaptive dock view
  if (selectedTake && !isRecording) {
    const dur = Math.max(0.1, selectedTake.durationSec);
    const pct = clamp((scrubTimeSec / dur) * 100, 0, 100);
    const sum = selectedTake.summary;

    return (
      <footer className="studio-panel shrink-0 space-y-1.5 rounded-2xl px-2.5 py-2">
        {/* Pattern Summary compact chips (tappable to explain) */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto text-[10px]">
          <span className="shrink-0 rounded-md bg-white/8 px-1.5 py-0.5 font-semibold text-[#f3efea]">
            Take #{selectedTake.index}
          </span>
          {sum.dominantVowel && (
            <button
              type="button"
              onClick={() => onExplain('ipa-map')}
              className="shrink-0 rounded-md bg-[#5ec29a]/15 px-1.5 py-0.5 font-semibold text-[#5ec29a] hover:bg-[#5ec29a]/25"
            >
              /{sum.dominantVowel}/
            </button>
          )}
          {sum.avgDfDelta !== null && (
            <button
              type="button"
              onClick={() => onExplain('throat-depth')}
              className={`font-mono-num shrink-0 rounded-md px-1.5 py-0.5 hover:brightness-110 ${
                sum.avgDfDelta <= -18
                  ? 'bg-[#5ec29a]/15 text-[#5ec29a]'
                  : sum.avgDfDelta >= 38
                    ? 'bg-[#e8715f]/15 text-[#e8715f]'
                    : 'bg-white/5 text-[#d6d0c7]'
              }`}
            >
              Throat {sum.avgDfDelta > 0 ? '+' : ''}
              {Math.round(sum.avgDfDelta)}
            </button>
          )}
          <button
            type="button"
            onClick={() => onExplain('forward-carry')}
            className="font-mono-num shrink-0 rounded-md bg-white/5 px-1.5 py-0.5 text-[#d6d0c7] hover:bg-white/10"
          >
            Carry {Math.round(sum.avgRingScore)}%
          </button>
          <button
            type="button"
            onClick={() => onExplain('tone-clarity')}
            className="shrink-0 rounded-md bg-white/5 px-1.5 py-0.5 capitalize text-[#d6d0c7] hover:bg-white/10"
          >
            {sum.clarityZone}
          </button>
          {sum.flags.map((flag) => (
            <button
              key={flag}
              type="button"
              onClick={() => onExplain(topicForFlag(flag))}
              className="shrink-0 rounded-md bg-[#f2b45b]/15 px-1.5 py-0.5 font-medium text-[#f2b45b] hover:bg-[#f2b45b]/25"
            >
              {flag}
            </button>
          ))}
        </div>

        {/* Timeline scrubber */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause replay' : 'Play replay'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2a2f35] text-[#f3efea] ring-1 ring-white/10 active:scale-95"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 translate-x-px" />
            )}
          </button>

          <div className="flex min-w-0 flex-1 items-center gap-2">
            <input
              type="range"
              aria-label="Scrub recorded take timeline"
              min={0}
              max={dur}
              step={0.02}
              value={clamp(scrubTimeSec, 0, dur)}
              onChange={(e) => onScrub(Number(e.target.value))}
              className="studio-scrubber flex-1"
              style={{ '--scrub-pct': `${pct}%` } as React.CSSProperties}
            />
            <span className="font-mono-num w-14 shrink-0 text-right text-[10px] text-[#a8a29a]">
              {scrubTimeSec.toFixed(1)}/{dur.toFixed(1)}s
            </span>
          </div>
        </div>

        {/* 8-take history chips + Ghost pinning + New Take */}
        <div className="flex items-center justify-between gap-2">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {takes.map((t) => {
              const active = t.id === selectedTake.id;
              const isGhost = t.id === ghostTakeId;
              const isPinned = t.id === pinnedGhostId;
              return (
                <div
                  key={t.id}
                  className={`flex shrink-0 items-center rounded-lg ring-1 transition-colors ${
                    active
                      ? 'bg-[#5ec29a]/20 ring-[#5ec29a]/50'
                      : 'bg-[#141618] ring-white/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTake(t.id)}
                    className={`px-2 py-1 text-[10px] font-semibold ${
                      active ? 'text-[#5ec29a]' : 'text-[#a8a29a]'
                    }`}
                  >
                    #{t.index}
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePinGhost(t.id)}
                    title={
                      isPinned
                        ? 'Unpin Ghost target'
                        : 'Pin this take as Ghost target'
                    }
                    aria-label={`Pin take ${t.index} as ghost`}
                    className={`pr-1.5 pl-0.5 py-1 ${
                      isPinned
                        ? 'text-[#7fa7b8]'
                        : isGhost
                          ? 'text-[#7fa7b8]/70'
                          : 'text-[#76716a] hover:text-[#a8a29a]'
                    }`}
                  >
                    <Pin className={`h-2.5 w-2.5 ${isPinned ? 'fill-current' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleGhost}
              aria-pressed={showGhost}
              title="Toggle Ghost overlay"
              className={`flex h-9 w-9 items-center justify-center rounded-xl ring-1 transition-colors ${
                showGhost
                  ? 'bg-[#7fa7b8]/20 text-[#7fa7b8] ring-[#7fa7b8]/45'
                  : 'bg-[#141618] text-[#76716a] ring-white/10'
              }`}
            >
              <Ghost className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onExitReplay}
              title="Return to live monitor"
              aria-label="Back to live"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#141618] text-[#a8a29a] ring-1 ring-white/10 hover:text-[#f3efea]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={handleRecPointerDown}
              onPointerUp={handleRecPointerUp}
              onPointerCancel={handleRecPointerCancel}
              className="flex h-9 select-none touch-none items-center gap-1.5 rounded-xl bg-[#e8715f] px-3 text-xs font-bold text-[#141618] shadow-md active:scale-95"
            >
              <Mic className="h-3.5 w-3.5" />
              Try
            </button>
          </div>
        </div>
      </footer>
    );
  }

  // Live / Recording thumb dock
  return (
    <footer className="studio-panel flex shrink-0 items-center justify-between gap-2 rounded-2xl px-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${
              isRecording ? 'bg-[#e8715f]' : 'bg-[#5ec29a]'
            }`}
          />
          <span className="font-mono-num text-xs font-semibold text-[#f3efea]">
            {isRecording
              ? `${Math.min(10, recordingElapsedSec).toFixed(1)}s`
              : 'Live'}
          </span>
          <span className="text-[10px] text-[#76716a]">
            {isRecording ? 'rolling 10s' : 'tap or hold'}
          </span>
        </div>

        {/* Quick takes chips when idle */}
        {takes.length > 0 && !isRecording && (
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
            {takes.slice(-4).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTake(t.id)}
                className="shrink-0 rounded-md bg-white/6 px-1.5 py-0.5 text-[10px] font-medium text-[#a8a29a] hover:bg-white/12 hover:text-[#f3efea]"
              >
                #{t.index} {t.summary.dominantVowel ? `/${t.summary.dominantVowel}/` : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Center dual-gesture thumb Record button */}
      <button
        type="button"
        onPointerDown={handleRecPointerDown}
        onPointerUp={handleRecPointerUp}
        onPointerCancel={handleRecPointerCancel}
        aria-label={isRecording ? 'Stop recording' : 'Record take (tap or hold)'}
        aria-pressed={isRecording}
        className={`flex h-14 w-14 shrink-0 select-none touch-none items-center justify-center rounded-full transition-transform active:scale-95 ${
          isRecording
            ? 'rec-active-ring bg-[#e8715f] text-[#141618]'
            : 'bg-[#f3efea] text-[#141618] shadow-lg ring-4 ring-[#e8715f]/30'
        }`}
      >
        {isRecording ? (
          <Square className="h-5 w-5 fill-current" />
        ) : (
          <Mic className="h-5 w-5" />
        )}
      </button>

      {/* Ghost toggle */}
      <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onToggleGhost}
          aria-pressed={showGhost}
          className={`flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-semibold ring-1 transition-colors ${
            showGhost && ghostTakeId
              ? 'bg-[#7fa7b8]/20 text-[#7fa7b8] ring-[#7fa7b8]/45'
              : 'bg-[#141618] text-[#a8a29a] ring-white/10'
          }`}
        >
          <Ghost className="h-4 w-4" />
          <span className="hidden sm:inline">Ghost</span>
        </button>
      </div>
    </footer>
  );
}
