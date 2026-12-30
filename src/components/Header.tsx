import {
  Camera,
  CameraOff,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  SlidersHorizontal,
} from 'lucide-react';
import type { InputMode, TrainingMode } from '../types/vocal';

interface HeaderProps {
  mode: TrainingMode;
  onModeChange: (mode: TrainingMode) => void;
  inputMode: InputMode;
  onToggleInputMode: () => void;
  videoLoading: boolean;
  monitorActive: boolean;
  micReady: boolean;
  onToggleMonitor: () => void;
  isDefaultCalibration: boolean;
  onOpenCalibration: () => void;
  onOpenHelp: () => void;
}

const MODE_TABS: Array<{ id: TrainingMode; label: string; full: string }> = [
  { id: 'deep', label: 'Deep', full: 'Deep Low Placement' },
  { id: 'projection', label: 'Project', full: 'Strain-Free Projection' },
  { id: 'clarity', label: 'Clarity', full: 'Tension-Free High Clarity' },
];

export function Header({
  mode,
  onModeChange,
  inputMode,
  onToggleInputMode,
  videoLoading,
  monitorActive,
  micReady,
  onToggleMonitor,
  isDefaultCalibration,
  onOpenCalibration,
  onOpenHelp,
}: HeaderProps) {
  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-1.5">
      <div
        role="tablist"
        aria-label="Training modes"
        className="flex items-center rounded-xl bg-[#1d2024] p-0.5 ring-1 ring-white/10"
      >
        {MODE_TABS.map((tab) => {
          const active = tab.id === mode;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              title={tab.full}
              onClick={() => onModeChange(tab.id)}
              className={`rounded-[10px] px-2.5 py-1.5 text-xs font-semibold tracking-tight transition-colors sm:px-3.5 ${
                active
                  ? 'bg-[#2a2f35] text-[#f3efea] shadow-sm'
                  : 'text-[#a8a29a] hover:text-[#f3efea]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleInputMode}
          aria-pressed={inputMode === 'video'}
          title={
            inputMode === 'video'
              ? 'Switch to Audio Only'
              : 'Enable Audio + Front Video'
          }
          className={`flex h-9 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium transition-colors ring-1 ${
            inputMode === 'video'
              ? 'bg-[#5ec29a]/15 text-[#5ec29a] ring-[#5ec29a]/35'
              : 'bg-[#1d2024] text-[#a8a29a] ring-white/10 hover:text-[#f3efea]'
          }`}
        >
          {videoLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : inputMode === 'video' ? (
            <Camera className="h-3.5 w-3.5" />
          ) : (
            <CameraOff className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {inputMode === 'video' ? 'Video' : 'Audio'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMonitor}
          aria-pressed={micReady && monitorActive}
          title={
            micReady && monitorActive
              ? 'Pause Live Monitor'
              : 'Start Live Monitor'
          }
          className={`flex h-9 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium transition-colors ring-1 ${
            micReady && monitorActive
              ? 'bg-[#f2b45b]/15 text-[#f2b45b] ring-[#f2b45b]/35'
              : 'bg-[#1d2024] text-[#a8a29a] ring-white/10 hover:text-[#f3efea]'
          }`}
        >
          {micReady && monitorActive ? (
            <Mic className="h-3.5 w-3.5" />
          ) : (
            <MicOff className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {micReady && monitorActive ? 'Live' : 'Paused'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCalibration}
          title={
            isDefaultCalibration
              ? 'Using voice defaults — tap to calibrate (45s)'
              : 'Recalibrate voice & posture'
          }
          className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#1d2024] text-[#a8a29a] ring-1 ring-white/10 transition-colors hover:text-[#f3efea]"
          aria-label="Calibration"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {isDefaultCalibration && (
            <span
              className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#f2b45b]"
              aria-hidden="true"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          title="Vocal Guide & abbreviations"
          aria-label="Open vocal guide"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1d2024] text-[#a8a29a] ring-1 ring-white/10 transition-colors hover:text-[#f3efea]"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
