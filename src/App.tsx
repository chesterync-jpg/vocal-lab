import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VocalFrameAnalyzer } from './audio/analyzer';
import { AudioEngine } from './audio/audioEngine';
import { BottomDock } from './components/BottomDock';
import { CalibrationModal } from './components/CalibrationModal';
import { DrillPill } from './components/DrillPill';
import { DrillSheet } from './components/DrillSheet';
import { Header } from './components/Header';
import { HelpPopoverModal } from './components/HelpPopoverModal';
import { IpaQuadrilateral } from './components/IpaQuadrilateral';
import { SagittalCutaway } from './components/SagittalCutaway';
import { TelemetryStrip } from './components/TelemetryStrip';
import { VideoPipOverlay } from './components/VideoPipOverlay';
import {
  getDrillsForMode,
  loadCustomDrills,
  saveCustomDrills,
} from './data/drills';
import type { HelpTopicId } from './data/glossary';
import {
  createDefaultProfile,
  loadCalibration,
  saveCalibration,
} from './fusion/calibration';
import { evaluateCoachingCue, summarizeTake } from './fusion/coach';
import {
  type CalibrationProfile,
  type DrillCard,
  type FrameMetrics,
  type InputMode,
  type IpaVowelId,
  type TakeRecord,
  type TrainingMode,
  type VideoFrameSnapshot,
  type VideoMetrics,
  type VoicedPoint,
  type VoicePresetId,
} from './types/vocal';
import type { FaceTracker } from './video/faceTracker';

const MAX_TAKES = 8;
const MAX_VIDEO_TAKES = 4;
const MAX_RECORD_MS = 10000;

function findClosestFrame(frames: FrameMetrics[], sec: number): FrameMetrics | null {
  if (frames.length === 0) return null;
  const targetMs = sec * 1000;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t < targetMs) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(frames[lo - 1].t - targetMs) < Math.abs(frames[lo].t - targetMs)) {
    return frames[lo - 1];
  }
  return frames[lo];
}

function findClosestSnapshot(
  snaps: VideoFrameSnapshot[],
  sec: number,
): string | null {
  if (snaps.length === 0) return null;
  const targetMs = sec * 1000;
  let best = snaps[0];
  let bestDiff = Math.abs(best.t - targetMs);
  for (let i = 1; i < snaps.length; i++) {
    const d = Math.abs(snaps[i].t - targetMs);
    if (d < bestDiff) {
      bestDiff = d;
      best = snaps[i];
    }
  }
  return best.dataUrl;
}

export default function App() {
  const savedCal = useMemo(() => loadCalibration(), []);
  const [profile, setProfile] = useState<CalibrationProfile>(
    () => savedCal ?? createDefaultProfile('mid'),
  );
  const [calOpen, setCalOpen] = useState(() => savedCal === null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopicId, setHelpTopicId] = useState<HelpTopicId | null>(null);
  const [mode, setMode] = useState<TrainingMode>('deep');

  const explainTopic = useCallback((id: HelpTopicId) => {
    setHelpTopicId(id);
    setHelpOpen(true);
  }, []);
  const [inputMode, setInputMode] = useState<InputMode>('audio');
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoExpanded, setVideoExpanded] = useState(false);
  const [micReady, setMicReady] = useState(false);
  const [monitorActive, setMonitorActive] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Drills
  const [customDrills, setCustomDrills] = useState<DrillCard[]>(() => loadCustomDrills());
  const modeDrills = useMemo(
    () => getDrillsForMode(mode, customDrills),
    [mode, customDrills],
  );
  const [drillIdxByMode, setDrillIdxByMode] = useState<Record<TrainingMode, number>>({
    deep: 0,
    projection: 0,
    clarity: 0,
  });
  const [drillSheetOpen, setDrillSheetOpen] = useState(false);
  const activeDrillIdx = drillIdxByMode[mode] % Math.max(1, modeDrills.length);
  const activeDrill = modeDrills[activeDrillIdx] ?? modeDrills[0];

  // Live visual state (coalesced cleanly via refs + animation frame)
  const [liveFrame, setLiveFrame] = useState<FrameMetrics | null>(null);
  const [liveTrail, setLiveTrail] = useState<VoicedPoint[]>([]);

  // Recording & 8-take history with Ghost pinning
  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const [takes, setTakes] = useState<TakeRecord[]>([]);
  const [selectedTakeId, setSelectedTakeId] = useState<string | null>(null);
  const [showGhost, setShowGhost] = useState(true);
  const [pinnedGhostId, setPinnedGhostId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [scrubTimeSec, setScrubTimeSec] = useState(0);

  const audioEngineRef = useRef<AudioEngine | null>(null);
  const analyzerRef = useRef<VocalFrameAnalyzer | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const faceTrackerRef = useRef<FaceTracker | null>(null);
  const videoLoopRef = useRef<number | null>(null);

  const latestFrameRef = useRef<FrameMetrics | null>(null);
  const latestVideoRef = useRef<VideoMetrics | null>(null);
  const latestRawFaceScaleRef = useRef<number>(0.35);
  const liveTrailRef = useRef<VoicedPoint[]>([]);
  const pendingRenderRef = useRef(false);
  const rafRenderRef = useRef<number | null>(null);

  const recordingRef = useRef(false);
  const recStartMsRef = useRef(0);
  const recFramesRef = useRef<FrameMetrics[]>([]);
  const recVideoSnapsRef = useRef<VideoFrameSnapshot[]>([]);
  const lastSnapMsRef = useRef(0);
  const takeCounterRef = useRef(0);
  const selectedTakeIdRef = useRef<string | null>(null);

  selectedTakeIdRef.current = selectedTakeId;

  // Keep analyzer & face tracker synced to active calibration profile
  useEffect(() => {
    analyzerRef.current?.setProfile(profile);
    faceTrackerRef.current?.setBaseline(profile.visualBaseline);
  }, [profile]);

  const scheduleLiveUiFlush = useCallback(() => {
    if (pendingRenderRef.current) return;
    pendingRenderRef.current = true;
    rafRenderRef.current = requestAnimationFrame(() => {
      pendingRenderRef.current = false;
      setLiveFrame(latestFrameRef.current);
      setLiveTrail([...liveTrailRef.current]);
      if (recordingRef.current) {
        setRecordingElapsedSec((performance.now() - recStartMsRef.current) / 1000);
      }
    });
  }, []);

  const ensureMic = useCallback(async (): Promise<boolean> => {
    setErrorBanner(null);
    if (!audioEngineRef.current) {
      audioEngineRef.current = new AudioEngine();
    }
    const engine = audioEngineRef.current;

    if (!analyzerRef.current) {
      analyzerRef.current = new VocalFrameAnalyzer(48000, profile);
    }

    engine.setChunkHandler((samples, sr, nowMs) => {
      const analyzer = analyzerRef.current;
      if (!analyzer) return;
      analyzer.setSampleRate(sr);
      const frame = analyzer.analyze(samples, nowMs, latestVideoRef.current);
      latestFrameRef.current = frame;

      if (frame.isVoiced && !frame.isHighPitch && frame.ipaX !== null && frame.ipaY !== null) {
        liveTrailRef.current.push({
          x: frame.ipaX,
          y: frame.ipaY,
          rColor: frame.rColorStrength,
          t: nowMs,
        });
        if (liveTrailRef.current.length > 26) {
          liveTrailRef.current.shift();
        }
      } else if (liveTrailRef.current.length > 0 && nowMs - liveTrailRef.current[liveTrailRef.current.length - 1].t > 550) {
        liveTrailRef.current = [];
      }

      if (recordingRef.current) {
        recFramesRef.current.push(frame);
        // Retain rolling latest 10 seconds (+ tiny margin)
        const cutoff = nowMs - MAX_RECORD_MS - 150;
        while (recFramesRef.current.length > 0 && recFramesRef.current[0].t < cutoff) {
          recFramesRef.current.shift();
        }
      }

      scheduleLiveUiFlush();
    });

    try {
      const sr = await engine.ensureStarted();
      analyzerRef.current.setSampleRate(sr);
      engine.setMonitoring(monitorActive);
      setMicReady(true);
      return true;
    } catch {
      setMicReady(false);
      setErrorBanner(
        'Microphone access denied or unavailable. Please allow microphone permission in your browser.',
      );
      return false;
    }
  }, [monitorActive, profile, scheduleLiveUiFlush]);

  const stopVideo = useCallback(() => {
    if (videoLoopRef.current !== null) {
      cancelAnimationFrame(videoLoopRef.current);
      videoLoopRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    latestVideoRef.current = null;
    setInputMode('audio');
    setVideoExpanded(false);
  }, []);

  const ensureVideo = useCallback(async (): Promise<boolean> => {
    setErrorBanner(null);
    if (videoStreamRef.current && faceTrackerRef.current?.isReady()) {
      setInputMode('video');
      return true;
    }
    setVideoLoading(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera unavailable');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 360 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      videoStreamRef.current = stream;
      setInputMode('video');

      // Lazy-load MediaPipe ONLY when toggled on
      if (!faceTrackerRef.current) {
        const { FaceTracker } = await import('./video/faceTracker');
        faceTrackerRef.current = new FaceTracker(profile.visualBaseline);
      }
      await faceTrackerRef.current.init();

      // Attach stream once <video> mounts
      const attach = () => {
        if (videoRef.current && videoStreamRef.current) {
          videoRef.current.srcObject = videoStreamRef.current;
          void videoRef.current.play().catch(() => {});
        }
      };
      requestAnimationFrame(attach);

      const loop = (nowMs: number) => {
        const vid = videoRef.current;
        const tracker = faceTrackerRef.current;
        if (vid && tracker && tracker.isReady()) {
          const out = tracker.processFrame(vid, nowMs);
          if (out) {
            latestVideoRef.current = out.metrics;
            if (out.rawScale > 0.01) latestRawFaceScaleRef.current = out.rawScale;
          }
          // Capture rolling ~9 fps mirrored JPEG snapshot while recording
          if (recordingRef.current && nowMs - lastSnapMsRef.current >= 110) {
            const url = tracker.captureSnapshot(vid);
            if (url) {
              recVideoSnapsRef.current.push({ t: nowMs, dataUrl: url });
              const cutoff = nowMs - MAX_RECORD_MS - 150;
              while (
                recVideoSnapsRef.current.length > 0 &&
                recVideoSnapsRef.current[0].t < cutoff
              ) {
                recVideoSnapsRef.current.shift();
              }
            }
            lastSnapMsRef.current = nowMs;
          }
        }
        videoLoopRef.current = requestAnimationFrame(loop);
      };
      videoLoopRef.current = requestAnimationFrame(loop);
      setVideoLoading(false);
      return true;
    } catch {
      stopVideo();
      setVideoLoading(false);
      setErrorBanner(
        'Camera or posture tracker failed to load. Continuing cleanly in Audio-Only mode.',
      );
      return false;
    }
  }, [profile.visualBaseline, stopVideo]);

  const handleToggleInputMode = () => {
    if (inputMode === 'video') {
      stopVideo();
    } else {
      void ensureVideo();
    }
  };

  const handleToggleMonitor = () => {
    if (!micReady) {
      setMonitorActive(true);
      void ensureMic();
      return;
    }
    const next = !monitorActive;
    setMonitorActive(next);
    audioEngineRef.current?.setMonitoring(next);
    if (!next) {
      liveTrailRef.current = [];
      setLiveTrail([]);
    }
  };

  const startRecording = useCallback(async () => {
    const ok = await ensureMic();
    if (!ok) return;
    audioEngineRef.current?.stopPlayback();
    setIsPlaying(false);
    setSelectedTakeId(null);
    setScrubTimeSec(0);
    recFramesRef.current = [];
    recVideoSnapsRef.current = [];
    liveTrailRef.current = [];
    recStartMsRef.current = performance.now();
    lastSnapMsRef.current = 0;
    recordingRef.current = true;
    audioEngineRef.current?.startRecording();
    setIsRecording(true);
    setRecordingElapsedSec(0);
  }, [ensureMic]);

  const stopRecording = useCallback(() => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    setIsRecording(false);

    const engine = audioEngineRef.current;
    if (!engine) return;
    const { pcm, sampleRate, durationSec } = engine.stopRecording();
    const rawFrames = recFramesRef.current;
    const rawSnaps = recVideoSnapsRef.current;
    const endMs = performance.now();
    const clipStartMs = Math.max(recStartMsRef.current, endMs - durationSec * 1000);

    const normalizedFrames: FrameMetrics[] = rawFrames
      .filter((f) => f.t >= clipStartMs - 120)
      .map((f) => ({
        ...f,
        t: Math.max(0, Math.min(durationSec * 1000, f.t - clipStartMs)),
      }));

    const normalizedSnaps: VideoFrameSnapshot[] = rawSnaps
      .filter((s) => s.t >= clipStartMs - 120)
      .map((s) => ({
        t: Math.max(0, Math.min(durationSec * 1000, s.t - clipStartMs)),
        dataUrl: s.dataUrl,
      }));

    if (durationSec < 0.15) return;

    takeCounterRef.current += 1;
    const newId = `take-${Date.now()}-${takeCounterRef.current}`;
    const take: TakeRecord = {
      id: newId,
      index: takeCounterRef.current,
      mode,
      drillId: activeDrill?.id ?? null,
      createdAt: Date.now(),
      durationSec,
      sampleRate,
      pcm,
      frames: normalizedFrames,
      videoFrames: normalizedSnaps,
      summary: summarizeTake(normalizedFrames, durationSec, profile),
    };

    setTakes((prev) => {
      const next = [...prev, take];
      while (next.length > MAX_TAKES) {
        next.shift();
      }
      // Cap stored video snapshot arrays to newest 4 video takes to protect mobile RAM
      let videoCount = 0;
      for (let i = next.length - 1; i >= 0; i--) {
        if (next[i].videoFrames.length > 0) {
          videoCount++;
          if (videoCount > MAX_VIDEO_TAKES) {
            next[i] = { ...next[i], videoFrames: [] };
          }
        }
      }
      return next;
    });

    setPinnedGhostId((prev) =>
      prev && prev !== newId ? prev : null,
    );
    setSelectedTakeId(newId);
    setScrubTimeSec(0);
  }, [activeDrill?.id, mode, profile]);

  const selectedTake = useMemo(
    () => takes.find((t) => t.id === selectedTakeId) ?? null,
    [takes, selectedTakeId],
  );

  // Resolve Ghost take: user-pinned take or immediately previous take
  const ghostTake = useMemo(() => {
    if (takes.length === 0) return null;
    if (pinnedGhostId) {
      const pinned = takes.find((t) => t.id === pinnedGhostId);
      if (pinned && pinned.id !== selectedTakeId) return pinned;
    }
    if (selectedTakeId) {
      const idx = takes.findIndex((t) => t.id === selectedTakeId);
      if (idx > 0) return takes[idx - 1];
      return null;
    }
    return takes[takes.length - 1];
  }, [takes, pinnedGhostId, selectedTakeId]);

  const handleTogglePlay = useCallback(() => {
    if (!selectedTake || !audioEngineRef.current) return;
    if (isPlaying) {
      audioEngineRef.current.stopPlayback();
      setIsPlaying(false);
    } else {
      const startAt =
        scrubTimeSec >= selectedTake.durationSec - 0.05 ? 0 : scrubTimeSec;
      setIsPlaying(true);
      audioEngineRef.current.playClip(
        selectedTake.pcm,
        selectedTake.sampleRate,
        startAt,
        (sec) => setScrubTimeSec(sec),
        () => setIsPlaying(false),
      );
    }
  }, [isPlaying, scrubTimeSec, selectedTake]);

  const handleScrub = useCallback(
    (sec: number) => {
      if (isPlaying) {
        audioEngineRef.current?.stopPlayback();
        setIsPlaying(false);
      }
      setScrubTimeSec(sec);
    },
    [isPlaying],
  );

  // Desktop keyboard shortcuts (ignored inside inputs or open dialogs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || calOpen || drillSheetOpen || helpOpen) {
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (recordingRef.current) stopRecording();
        else void startRecording();
      } else if (e.code === 'KeyP' && selectedTakeIdRef.current) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowLeft' && selectedTake) {
        e.preventDefault();
        handleScrub(Math.max(0, scrubTimeSec - 0.1));
      } else if (e.code === 'ArrowRight' && selectedTake) {
        e.preventDefault();
        handleScrub(Math.min(selectedTake.durationSec, scrubTimeSec + 0.1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    calOpen,
    drillSheetOpen,
    helpOpen,
    handleScrub,
    handleTogglePlay,
    scrubTimeSec,
    selectedTake,
    startRecording,
    stopRecording,
  ]);

  // Clean unmount teardown
  useEffect(() => {
    return () => {
      if (rafRenderRef.current !== null) cancelAnimationFrame(rafRenderRef.current);
      stopVideo();
      faceTrackerRef.current?.dispose();
      audioEngineRef.current?.dispose();
    };
  }, [stopVideo]);

  const displayFrame = useMemo(() => {
    if (selectedTake && !isRecording) {
      return findClosestFrame(selectedTake.frames, scrubTimeSec);
    }
    return liveFrame;
  }, [isRecording, liveFrame, scrubTimeSec, selectedTake]);

  const replaySnapshotUrl = useMemo(() => {
    if (selectedTake && !isRecording) {
      return findClosestSnapshot(selectedTake.videoFrames, scrubTimeSec);
    }
    return null;
  }, [isRecording, scrubTimeSec, selectedTake]);

  const activeCluster = useMemo(() => {
    if (selectedTake && !isRecording) {
      return selectedTake.summary.voicedPoints;
    }
    return [];
  }, [isRecording, selectedTake]);

  const activeTrail = useMemo(() => {
    if (selectedTake && !isRecording) {
      const targetMs = scrubTimeSec * 1000;
      const pts: VoicedPoint[] = [];
      for (const f of selectedTake.frames) {
        if (
          f.t <= targetMs &&
          f.t >= targetMs - 650 &&
          f.isVoiced &&
          !f.isHighPitch &&
          f.ipaX !== null &&
          f.ipaY !== null
        ) {
          pts.push({ x: f.ipaX, y: f.ipaY, rColor: f.rColorStrength, t: f.t });
        }
      }
      return pts;
    }
    return liveTrail;
  }, [isRecording, liveTrail, scrubTimeSec, selectedTake]);

  const coachingCue = useMemo(() => {
    if (!micReady && !selectedTake && !isRecording) {
      return {
        severity: 'neutral' as const,
        title: 'Microphone paused',
        detail: 'Tap Live or Record below to enable real-time voice tracking.',
        badge: 'Mic Off',
      };
    }
    return evaluateCoachingCue(mode, displayFrame, profile);
  }, [displayFrame, isRecording, micReady, mode, profile, selectedTake]);

  const cycleDrill = (dir: -1 | 1) => {
    setDrillIdxByMode((prev) => ({
      ...prev,
      [mode]:
        (prev[mode] + dir + modeDrills.length) % Math.max(1, modeDrills.length),
    }));
  };

  const handleAddCustomDrill = (
    prompt: string,
    title: string,
    targetVowels: IpaVowelId[],
  ) => {
    const newDrill: DrillCard = {
      id: `custom-${Date.now()}`,
      mode,
      category: 'custom',
      title,
      prompt,
      hint: 'Custom practice phrase (saved locally).',
      targetVowels,
      isCustom: true,
    };
    const next = [...customDrills, newDrill];
    setCustomDrills(next);
    saveCustomDrills(next);
    const updatedList = getDrillsForMode(mode, next);
    setDrillIdxByMode((prev) => ({ ...prev, [mode]: updatedList.length - 1 }));
  };

  const handleDeleteCustomDrill = (id: string) => {
    const next = customDrills.filter((d) => d.id !== id);
    setCustomDrills(next);
    saveCustomDrills(next);
    setDrillIdxByMode((prev) => ({ ...prev, [mode]: 0 }));
  };

  const handleCalibrationComplete = (nextProfile: CalibrationProfile) => {
    setProfile(nextProfile);
    saveCalibration(nextProfile);
    setMonitorActive(true);
  };

  const handleSkipWithPreset = (preset: VoicePresetId) => {
    const p = createDefaultProfile(preset);
    setProfile(p);
    saveCalibration(p);
  };

  return (
    <main className="studio-shell mx-auto flex max-w-5xl flex-col gap-1.5 overflow-hidden">
      <h1 className="sr-only">
        Vocal Lab — Real-Time Vocal Placement &amp; Strain-Free Practice Studio
      </h1>

      <Header
        mode={mode}
        onModeChange={setMode}
        inputMode={inputMode}
        onToggleInputMode={handleToggleInputMode}
        videoLoading={videoLoading}
        monitorActive={monitorActive}
        micReady={micReady}
        onToggleMonitor={handleToggleMonitor}
        isDefaultCalibration={profile.isDefaultPreset}
        onOpenCalibration={() => setCalOpen(true)}
        onOpenHelp={() => {
          setHelpTopicId(null);
          setHelpOpen(true);
        }}
      />

      {errorBanner && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[#e8715f]/40 bg-[#e8715f]/15 px-3 py-1.5 text-[11px] text-[#f3efea]"
        >
          <span className="truncate">{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="shrink-0 font-semibold text-[#e8715f]"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeDrill && (
        <DrillPill
          drill={activeDrill}
          index={activeDrillIdx}
          total={modeDrills.length}
          onPrev={() => cycleDrill(-1)}
          onNext={() => cycleDrill(1)}
          onOpenSheet={() => setDrillSheetOpen(true)}
        />
      )}

      {/* Primary zero-scroll visual stage: IPA always visible + Sagittal + optional Video PiP */}
      <div className="relative grid min-h-0 flex-1 grid-cols-[1.28fr_0.82fr] gap-1.5 sm:grid-cols-[1.45fr_0.85fr]">
        <div className="min-h-0">
          <IpaQuadrilateral
            currentFrame={displayFrame}
            liveTrail={activeTrail}
            clusterPoints={activeCluster}
            ghostPoints={ghostTake?.summary.voicedPoints ?? []}
            showGhost={showGhost && Boolean(ghostTake)}
            targetVowels={activeDrill?.targetVowels ?? []}
            onExplain={explainTopic}
          />
        </div>

        <div className="relative min-h-0">
          {!((inputMode === 'video' || Boolean(selectedTake && !isRecording && replaySnapshotUrl)) && videoExpanded) && (
            <SagittalCutaway frame={displayFrame} onExplain={explainTopic} />
          )}

          {(inputMode === 'video' || Boolean(selectedTake && !isRecording && replaySnapshotUrl)) && (
            <div
              className={
                videoExpanded
                  ? 'absolute inset-0'
                  : 'absolute right-1.5 top-8 z-10'
              }
            >
              <VideoPipOverlay
                videoRef={videoRef}
                metrics={displayFrame?.video ?? null}
                replaySnapshotUrl={replaySnapshotUrl}
                isReplaying={Boolean(selectedTake && !isRecording)}
                expanded={videoExpanded}
                onToggleExpand={() => setVideoExpanded((v) => !v)}
                onExplain={explainTopic}
              />
            </div>
          )}
        </div>
      </div>

      <TelemetryStrip
        mode={mode}
        frame={displayFrame}
        cue={coachingCue}
        onExplain={explainTopic}
      />

      <BottomDock
        isRecording={isRecording}
        recordingElapsedSec={recordingElapsedSec}
        selectedTake={selectedTake}
        takes={takes}
        isPlaying={isPlaying}
        scrubTimeSec={scrubTimeSec}
        showGhost={showGhost}
        ghostTakeId={ghostTake?.id ?? null}
        pinnedGhostId={pinnedGhostId}
        onStartRecording={() => void startRecording()}
        onStopRecording={stopRecording}
        onSelectTake={(id) => {
          audioEngineRef.current?.stopPlayback();
          setIsPlaying(false);
          setSelectedTakeId(id);
          setScrubTimeSec(0);
        }}
        onExitReplay={() => {
          audioEngineRef.current?.stopPlayback();
          setIsPlaying(false);
          setSelectedTakeId(null);
        }}
        onTogglePlay={handleTogglePlay}
        onScrub={handleScrub}
        onToggleGhost={() => setShowGhost((g) => !g)}
        onTogglePinGhost={(id) =>
          setPinnedGhostId((prev) => (prev === id ? null : id))
        }
        onExplain={explainTopic}
      />

      <DrillSheet
        open={drillSheetOpen}
        mode={mode}
        drills={modeDrills}
        activeDrillId={activeDrill?.id ?? ''}
        onSelect={(id) => {
          const idx = modeDrills.findIndex((d) => d.id === id);
          if (idx >= 0) {
            setDrillIdxByMode((prev) => ({ ...prev, [mode]: idx }));
          }
        }}
        onAddCustom={handleAddCustomDrill}
        onDeleteCustom={handleDeleteCustomDrill}
        onClose={() => setDrillSheetOpen(false)}
      />

      <CalibrationModal
        open={calOpen}
        initialProfile={profile}
        videoEnabled={inputMode === 'video'}
        latestFrameRef={latestFrameRef}
        latestRawFaceScaleRef={latestRawFaceScaleRef}
        onEnsureMic={ensureMic}
        onEnsureVideo={ensureVideo}
        onComplete={handleCalibrationComplete}
        onSkipWithPreset={handleSkipWithPreset}
        onClose={() => setCalOpen(false)}
      />

      <HelpPopoverModal
        open={helpOpen}
        topicId={helpTopicId}
        onSelectTopic={setHelpTopicId}
        onClose={() => setHelpOpen(false)}
      />
    </main>
  );
}
