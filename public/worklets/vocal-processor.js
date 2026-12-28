/* Pure AudioWorkletProcessor collecting mono Float32 PCM hops for main-thread DSP */
class VocalProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunkSize = 1024;
    this.buffer = new Float32Array(this.chunkSize);
    this.offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channel = input[0];
    let i = 0;

    while (i < channel.length) {
      const remaining = this.chunkSize - this.offset;
      const toCopy = Math.min(remaining, channel.length - i);
      this.buffer.set(channel.subarray(i, i + toCopy), this.offset);
      this.offset += toCopy;
      i += toCopy;

      if (this.offset >= this.chunkSize) {
        const out = new Float32Array(this.buffer);
        this.port.postMessage(
          { type: 'audio', samples: out, sampleRate },
          [out.buffer],
        );
        this.offset = 0;
      }
    }

    return true;
  }
}

registerProcessor('vocal-processor', VocalProcessor);
