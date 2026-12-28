export type AudioChunkHandler = (
  samples: Float32Array,
  sampleRate: number,
  nowMs: number,
) => void;

const MAX_RECORD_SECONDS = 10;

/**
 * Manages raw microphone capture (echoCancellation/noiseSuppression/AGC off),
 * AudioWorklet streaming with ScriptProcessor fallback, rolling 10-second
 * Float32 PCM ring buffer, and leak-free clip playback/scrubbing.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private fallbackNode: ScriptProcessorNode | null = null;
  private sinkGain: GainNode | null = null;
  private onChunk: AudioChunkHandler | null = null;
  private monitoringActive = false;

  // Rolling 10-second PCM ring buffer
  private recording = false;
  private ringBuffer: Float32Array = new Float32Array(48000 * MAX_RECORD_SECONDS);
  private ringWritePos = 0;
  private ringFilled = 0;
  private recordedSampleRate = 48000;

  // Playback state
  private playbackSource: AudioBufferSourceNode | null = null;
  private playbackRafId: number | null = null;

  getSampleRate(): number {
    return this.ctx?.sampleRate ?? this.recordedSampleRate;
  }

  isStreamActive(): boolean {
    return this.stream !== null && this.stream.active;
  }

  setChunkHandler(handler: AudioChunkHandler | null): void {
    this.onChunk = handler;
  }

  setMonitoring(active: boolean): void {
    this.monitoringActive = active;
  }

  async ensureStarted(): Promise<number> {
    if (this.stream && this.ctx && this.ctx.state !== 'closed') {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return this.ctx.sampleRate;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
      video: false,
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      stream.getTracks().forEach((t) => t.stop());
      throw new Error('Web Audio API is not supported in this browser.');
    }

    const ctx = new AudioCtx({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    this.ctx = ctx;
    this.stream = stream;
    this.recordedSampleRate = ctx.sampleRate;
    this.ringBuffer = new Float32Array(ctx.sampleRate * MAX_RECORD_SECONDS);
    this.ringWritePos = 0;
    this.ringFilled = 0;

    const source = ctx.createMediaStreamSource(stream);
    const silentSink = ctx.createGain();
    silentSink.gain.value = 0;
    silentSink.connect(ctx.destination);
    this.sourceNode = source;
    this.sinkGain = silentSink;

    const handleSamples = (samples: Float32Array, sr: number) => {
      if (this.recording) {
        this.pushToRing(samples);
      }
      if (this.monitoringActive || this.recording) {
        this.onChunk?.(samples, sr, performance.now());
      }
    };

    let workletLoaded = false;
    if (ctx.audioWorklet) {
      try {
        const workletUrl = new URL(
          `${import.meta.env.BASE_URL}worklets/vocal-processor.js`,
          window.location.href,
        );
        await ctx.audioWorklet.addModule(workletUrl.href);
        const node = new AudioWorkletNode(ctx, 'vocal-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 1,
        });
        node.port.onmessage = (event: MessageEvent<{ type: string; samples: Float32Array; sampleRate: number }>) => {
          if (event.data?.type === 'audio') {
            handleSamples(event.data.samples, event.data.sampleRate || ctx.sampleRate);
          }
        };
        source.connect(node);
        node.connect(silentSink);
        this.workletNode = node;
        workletLoaded = true;
      } catch {
        workletLoaded = false;
      }
    }

    if (!workletLoaded) {
      // Fallback for older WebViews lacking AudioWorklet
      const proc = ctx.createScriptProcessor(1024, 1, 1);
      proc.onaudioprocess = (ev) => {
        const input = ev.inputBuffer.getChannelData(0);
        handleSamples(new Float32Array(input), ctx.sampleRate);
      };
      source.connect(proc);
      proc.connect(silentSink);
      this.fallbackNode = proc;
    }

    return ctx.sampleRate;
  }

  private pushToRing(chunk: Float32Array): void {
    const cap = this.ringBuffer.length;
    if (cap === 0) return;
    if (chunk.length >= cap) {
      this.ringBuffer.set(chunk.subarray(chunk.length - cap));
      this.ringWritePos = 0;
      this.ringFilled = cap;
      return;
    }
    const firstPart = Math.min(chunk.length, cap - this.ringWritePos);
    this.ringBuffer.set(chunk.subarray(0, firstPart), this.ringWritePos);
    const remain = chunk.length - firstPart;
    if (remain > 0) {
      this.ringBuffer.set(chunk.subarray(firstPart), 0);
    }
    this.ringWritePos = (this.ringWritePos + chunk.length) % cap;
    this.ringFilled = Math.min(cap, this.ringFilled + chunk.length);
  }

  startRecording(): void {
    this.stopPlayback();
    this.ringWritePos = 0;
    this.ringFilled = 0;
    this.recording = true;
  }

  stopRecording(): { pcm: Float32Array; sampleRate: number; durationSec: number } {
    this.recording = false;
    const cap = this.ringBuffer.length;
    const len = this.ringFilled;
    const out = new Float32Array(len);

    if (len > 0) {
      if (len < cap) {
        out.set(this.ringBuffer.subarray(0, len));
      } else {
        const firstPart = cap - this.ringWritePos;
        out.set(this.ringBuffer.subarray(this.ringWritePos, cap), 0);
        out.set(this.ringBuffer.subarray(0, this.ringWritePos), firstPart);
      }
    }

    return {
      pcm: out,
      sampleRate: this.recordedSampleRate,
      durationSec: this.recordedSampleRate > 0 ? len / this.recordedSampleRate : 0,
    };
  }

  playClip(
    pcm: Float32Array,
    sampleRate: number,
    startOffsetSec: number,
    onProgress: (sec: number) => void,
    onEnded: () => void,
  ): void {
    this.stopPlayback();
    if (pcm.length === 0 || sampleRate <= 0) {
      onEnded();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
    }
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const duration = pcm.length / sampleRate;
    const safeOffset = Math.max(0, Math.min(duration - 0.02, startOffsetSec));
    const buf = ctx.createBuffer(1, pcm.length, sampleRate);
    buf.getChannelData(0).set(pcm);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    this.playbackSource = src;

    const startedAt = ctx.currentTime;
    const tick = () => {
      if (this.playbackSource !== src) return;
      const elapsed = ctx.currentTime - startedAt;
      const cur = Math.min(duration, safeOffset + elapsed);
      onProgress(cur);
      if (cur < duration) {
        this.playbackRafId = requestAnimationFrame(tick);
      }
    };

    src.onended = () => {
      if (this.playbackSource === src) {
        this.stopPlayback();
        onProgress(0);
        onEnded();
      }
    };

    src.start(0, safeOffset);
    this.playbackRafId = requestAnimationFrame(tick);
  }

  stopPlayback(): void {
    if (this.playbackRafId !== null) {
      cancelAnimationFrame(this.playbackRafId);
      this.playbackRafId = null;
    }
    if (this.playbackSource) {
      try {
        this.playbackSource.onended = null;
        this.playbackSource.stop();
        this.playbackSource.disconnect();
      } catch {
        // Already stopped
      }
      this.playbackSource = null;
    }
  }

  dispose(): void {
    this.stopPlayback();
    this.recording = false;
    this.monitoringActive = false;
    try {
      this.workletNode?.disconnect();
      this.fallbackNode?.disconnect();
      this.sourceNode?.disconnect();
      this.sinkGain?.disconnect();
    } catch {
      // ignore
    }
    this.workletNode = null;
    this.fallbackNode = null;
    this.sourceNode = null;
    this.sinkGain = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
