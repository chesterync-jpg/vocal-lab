import {
  clamp,
  type VideoMetrics,
  type VisualBaseline,
} from '../types/vocal';
import {
  computeFaceScale,
  evaluateDistanceWarning,
  extractHeadPitchDeg,
} from './headPose';

const WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const MODEL_CDN =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

interface LandmarkerResult {
  faceLandmarks?: Array<Array<{ x: number; y: number; z?: number }>>;
  faceBlendshapes?: Array<{
    categories: Array<{ categoryName: string; score: number }>;
  }>;
  facialTransformationMatrixes?: Array<{ data: Float32Array | number[] }>;
}

interface LandmarkerInstance {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): LandmarkerResult;
  close(): void;
}

function getScore(
  categories: Array<{ categoryName: string; score: number }>,
  name: string,
): number {
  const found = categories.find((c) => c.categoryName === name);
  return found && Number.isFinite(found.score) ? found.score : 0;
}

/**
 * Lazy-loaded MediaPipe FaceLandmarker wrapper.
 * NEVER imports @mediapipe/tasks-vision at module evaluation time so
 * Audio-Only mode incurs zero bundle/WASM/network cost.
 */
export class FaceTracker {
  private landmarker: LandmarkerInstance | null = null;
  private loadingPromise: Promise<void> | null = null;
  private lastProcessedMs = 0;
  private readonly minFrameIntervalMs: number;
  private baseline: VisualBaseline | null = null;

  private snapCanvas: HTMLCanvasElement | null = null;
  private snapCtx: CanvasRenderingContext2D | null = null;

  private smooth = {
    jawOpen: 0,
    mouthPucker: 0,
    mouthFunnel: 0,
    mouthStretch: 0,
    headPitchDeg: 0,
    faceScale: 0.35,
  };

  constructor(baseline: VisualBaseline | null = null) {
    this.baseline = baseline;
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    // 14 fps mobile, 18 fps desktop
    this.minFrameIntervalMs = isCoarsePointer ? 72 : 55;
  }

  setBaseline(baseline: VisualBaseline | null): void {
    this.baseline = baseline;
  }

  isReady(): boolean {
    return this.landmarker !== null;
  }

  async init(): Promise<void> {
    if (this.landmarker) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_CDN);

      try {
        this.landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MODEL_CDN,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
      } catch {
        // Fallback to CPU delegate on browsers without WebGL2 GPU delegate
        this.landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MODEL_CDN,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
      }
    })();

    try {
      await this.loadingPromise;
    } catch (err) {
      this.loadingPromise = null;
      throw err;
    }
  }

  processFrame(video: HTMLVideoElement, nowMs: number): {
    metrics: VideoMetrics;
    rawScale: number;
  } | null {
    if (!this.landmarker || video.readyState < 2) return null;
    if (nowMs - this.lastProcessedMs < this.minFrameIntervalMs) return null;
    this.lastProcessedMs = nowMs;

    const result = this.landmarker.detectForVideo(video, nowMs);
    const landmarks = result.faceLandmarks?.[0];
    const shapes = result.faceBlendshapes?.[0]?.categories;
    const matrix = result.facialTransformationMatrixes?.[0]?.data;

    if (!landmarks || !shapes) {
      return {
        rawScale: 0,
        metrics: {
          faceDetected: false,
          jawOpen: this.smooth.jawOpen,
          jawOpenDelta: 0,
          mouthPucker: this.smooth.mouthPucker,
          mouthPuckerDelta: 0,
          mouthFunnel: this.smooth.mouthFunnel,
          mouthStretch: this.smooth.mouthStretch,
          headPitchDeg: this.smooth.headPitchDeg,
          headPitchDeltaDeg: 0,
          faceScaleRatio: 1,
          distanceWarning: 'ok',
        },
      };
    }

    const alpha = 0.35;
    const jawRaw = getScore(shapes, 'jawOpen');
    const puckerRaw = getScore(shapes, 'mouthPucker');
    const funnelRaw = getScore(shapes, 'mouthFunnel');
    const stretchRaw =
      (getScore(shapes, 'mouthStretchLeft') +
        getScore(shapes, 'mouthStretchRight')) /
      2;
    const pitchRaw = matrix ? extractHeadPitchDeg(matrix) : 0;
    const scaleRaw = computeFaceScale(landmarks);

    this.smooth.jawOpen += alpha * (jawRaw - this.smooth.jawOpen);
    this.smooth.mouthPucker += alpha * (puckerRaw - this.smooth.mouthPucker);
    this.smooth.mouthFunnel += alpha * (funnelRaw - this.smooth.mouthFunnel);
    this.smooth.mouthStretch += alpha * (stretchRaw - this.smooth.mouthStretch);
    this.smooth.headPitchDeg += alpha * (pitchRaw - this.smooth.headPitchDeg);
    if (scaleRaw > 0.01) {
      this.smooth.faceScale += alpha * (scaleRaw - this.smooth.faceScale);
    }

    const base = this.baseline;
    const { faceScaleRatio, distanceWarning } = evaluateDistanceWarning(
      this.smooth.faceScale,
      base?.faceScale ?? null,
    );

    return {
      rawScale: scaleRaw,
      metrics: {
        faceDetected: true,
        jawOpen: clamp(this.smooth.jawOpen, 0, 1),
        jawOpenDelta: clamp(this.smooth.jawOpen - (base?.jawOpen ?? 0.04), -1, 1),
        mouthPucker: clamp(this.smooth.mouthPucker, 0, 1),
        mouthPuckerDelta: clamp(
          this.smooth.mouthPucker - (base?.mouthPucker ?? 0.05),
          -1,
          1,
        ),
        mouthFunnel: clamp(this.smooth.mouthFunnel, 0, 1),
        mouthStretch: clamp(this.smooth.mouthStretch, 0, 1),
        headPitchDeg: this.smooth.headPitchDeg,
        headPitchDeltaDeg: clamp(
          this.smooth.headPitchDeg - (base?.headPitchDeg ?? 0),
          -60,
          60,
        ),
        faceScaleRatio,
        distanceWarning,
      },
    };
  }

  /**
   * Captures a compact mirrored JPEG frame from the live webcam feed for the
   * rolling 10-second codec-independent scrub buffer.
   */
  captureSnapshot(video: HTMLVideoElement): string | null {
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    const targetW = 192;
    const targetH = Math.max(
      120,
      Math.round((video.videoHeight / video.videoWidth) * targetW),
    );
    if (!this.snapCanvas) {
      this.snapCanvas = document.createElement('canvas');
      this.snapCtx = this.snapCanvas.getContext('2d');
    }
    if (!this.snapCtx) return null;
    if (this.snapCanvas.width !== targetW || this.snapCanvas.height !== targetH) {
      this.snapCanvas.width = targetW;
      this.snapCanvas.height = targetH;
    }
    this.snapCtx.save();
    this.snapCtx.scale(-1, 1);
    this.snapCtx.drawImage(video, -targetW, 0, targetW, targetH);
    this.snapCtx.restore();
    try {
      return this.snapCanvas.toDataURL('image/jpeg', 0.62);
    } catch {
      return null;
    }
  }

  dispose(): void {
    try {
      this.landmarker?.close();
    } catch {
      // ignore close errors
    }
    this.landmarker = null;
    this.loadingPromise = null;
    this.snapCanvas = null;
    this.snapCtx = null;
  }
}
