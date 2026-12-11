/**
 * Tire squeal for the steering test: filtered noise whose loudness and pitch
 * follow how far past their grip the tires are. You hear the car start to
 * slide before you see it.
 */
export interface Squeal {
  unlock(): void;
  /** Every frame: front and rear slide past the peak (0 when gripping), 0 to stop. */
  set(front: number, rear: number): void;
}

export function createSqueal(): Squeal {
  let ctx: AudioContext | null = null;
  let gain: GainNode | null = null;
  let band: BiquadFilterNode | null = null;
  return {
    unlock() {
      if (ctx) {
        if (ctx.state === 'suspended') void ctx.resume();
        return;
      }
      const C = window.AudioContext;
      if (!C) return;
      ctx = new C();
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      // A fixed noise pattern (no randomness needed for a sound).
      let x = 12345;
      for (let i = 0; i < len; i++) {
        x = (x * 1103515245 + 12345) & 0x7fffffff;
        data[i] = (x / 0x7fffffff) * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1800;
      band.Q.value = 9;
      gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(band).connect(gain).connect(ctx.destination);
      src.start();
    },
    set(front, rear) {
      if (!ctx || !gain || !band) return;
      const slide = Math.max(front * 0.7, rear);
      const level = Math.min(1, Math.max(0, slide - 0.1) * 1.2);
      gain.gain.setTargetAtTime(level * 0.22, ctx.currentTime, 0.04);
      // A rear slide squeals higher and sharper than a front push.
      band.frequency.setTargetAtTime(1500 + rear * 500 + level * 400, ctx.currentTime, 0.05);
    },
  };
}
