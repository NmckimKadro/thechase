/**
 * Placeholder sound: a synthesized engine whose pitch follows your speed, short
 * tones for the countdown and contact, and the spotter's calls through the
 * browser's speech voice. Real recorded audio replaces this in Phase 6. Nothing
 * plays until the first tap (browsers require it), and everything is muted
 * when Sound is off.
 */
import type { RaceEvent } from '../sim';
import { engineTone, hapticFor, radioFor } from './cues';

export interface Audio {
  /** Call from a tap or key press: creates or wakes the audio context. */
  unlock(): void;
  /** Every frame while racing. `speed` is a fraction of base speed. */
  engine(speed: number, gas: boolean): void;
  /** Fade the engine out (results, menu, pause). */
  idle(): void;
  event(e: RaceEvent): void;
  say(text: string): void;
  setSound(on: boolean): void;
  setHaptics(on: boolean): void;
}

type Ctx = AudioContext;

export function createAudio(): Audio {
  let ctx: Ctx | null = null;
  let master: GainNode | null = null;
  let engineGain: GainNode | null = null;
  let filter: BiquadFilterNode | null = null;
  let oscs: { osc: OscillatorNode; mult: number }[] = [];
  let sound = true;
  let haptics = true;
  let lastSpoken = '';
  let lastSpokenAt = 0;

  function build(c: Ctx) {
    master = c.createGain();
    master.gain.value = sound ? 1 : 0;
    master.connect(c.destination);
    filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    filter.Q.value = 4;
    engineGain = c.createGain();
    engineGain.gain.value = 0;
    filter.connect(engineGain).connect(master);
    // A V8-ish growl: a saw, a square an octave down and a slightly detuned saw.
    oscs = [
      ['sawtooth', 1, 0],
      ['square', 0.5, 0],
      ['sawtooth', 2, 7],
    ].map(([type, mult, detune]) => {
      const o = c.createOscillator();
      o.type = type as OscillatorType;
      o.frequency.value = 60 * (mult as number);
      o.detune.value = detune as number;
      o.connect(filter as BiquadFilterNode);
      o.start();
      return { osc: o, mult: mult as number };
    });
  }

  function tone(freq: number, seconds: number, type: OscillatorType = 'square', level = 0.12) {
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + seconds + 0.02);
  }

  function crunch(seconds: number, level: number) {
    if (!ctx || !master) return;
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Placeholder noise burst; UI code, not the sim, so Math.random is fine here.
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = level;
    src.connect(g).connect(master);
    src.start();
  }

  function vibrate(pattern: number | number[] | null) {
    if (!haptics || pattern === null) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Not supported here (iPhone Safari): no haptics.
    }
  }

  function say(text: string) {
    if (!sound || typeof speechSynthesis === 'undefined') return;
    const now = performance.now();
    // Don't stack calls: a newer call replaces one still waiting, and the same call isn't repeated quickly.
    if (text === lastSpoken && now - lastSpokenAt < 1500) return;
    lastSpoken = text;
    lastSpokenAt = now;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.25;
    u.pitch = 0.9;
    u.volume = 0.9;
    speechSynthesis.speak(u);
  }

  return {
    unlock() {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!ctx) {
        ctx = new AC();
        build(ctx);
      }
      if (ctx.state === 'suspended') void ctx.resume();
    },
    engine(speed, gas) {
      if (!ctx || !engineGain || !filter) return;
      const t = ctx.currentTime;
      const e = engineTone(speed, gas);
      for (const { osc, mult } of oscs) osc.frequency.setTargetAtTime(e.freq * mult, t, 0.06);
      filter.frequency.setTargetAtTime(e.cutoff, t, 0.08);
      engineGain.gain.setTargetAtTime(e.gain, t, 0.1);
    },
    idle() {
      if (!ctx || !engineGain) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    },
    event(e) {
      vibrate(hapticFor(e));
      switch (e.type) {
        case 'countdown':
          tone(440, 0.18);
          break;
        case 'green':
          tone(880, 0.4);
          break;
        case 'contact':
          crunch(e.kind === 'side' ? 0.15 : 0.3, e.kind === 'side' ? 0.25 : 0.4);
          break;
        case 'blocked':
          if (e.reason === 'car') tone(220, 0.12, 'triangle', 0.1);
          break;
      }
      const radio = radioFor(e);
      if (radio) say(radio);
    },
    say,
    setSound(on) {
      sound = on;
      if (ctx && master) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05);
      if (!on && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    },
    setHaptics(on) {
      haptics = on;
    },
  };
}
