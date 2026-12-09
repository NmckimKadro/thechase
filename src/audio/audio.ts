/**
 * The game's sound, all synthesized (no audio files to download):
 * - your engine, whose pitch follows your speed and opens up on the gas;
 * - the pack: other engines, louder the closer and the more cars around you;
 * - wind and road noise that rise with speed;
 * - the crowd, a quiet bed that roars at the green, wrecks and the finish;
 * - tones for the countdown, contact and menu taps;
 * - the spotter, through the browser's speech voice.
 * Nothing plays until the first tap (browsers require it), and everything is
 * muted when Sound is off. What plays when is in `cues.ts`.
 */
import { haptic } from '../platform/device';
import type { RaceEvent } from '../sim';
import {
  CROWD_BED,
  crowdFor,
  engineTone,
  hapticFor,
  radioFor,
  UI_TONES,
  windLevel,
  type UiTone,
} from './cues';

export interface Audio {
  /** Call from a tap or key press: creates or wakes the audio context. */
  unlock(): void;
  /**
   * Every frame while racing. `speed` is a fraction of base speed; `pack` is
   * how loud the cars around you are (`packLevel`).
   */
  engine(speed: number, gas: boolean, pack: number): void;
  /** Fade the engines, wind and crowd out (results, menu, pause). */
  idle(): void;
  /** A menu tap. */
  ui(kind: UiTone): void;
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
  /** Picks among a call's ways of saying it. */
  let radioCount = 0;
  let packGain: GainNode | null = null;
  let packFilter: BiquadFilterNode | null = null;
  let packOscs: { osc: OscillatorNode; mult: number }[] = [];
  let windGain: GainNode | null = null;
  let windFilter: BiquadFilterNode | null = null;
  let crowdGain: GainNode | null = null;
  let crowd = 0;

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

    // The pack: two detuned saws a little below your engine, muffled.
    packFilter = c.createBiquadFilter();
    packFilter.type = 'lowpass';
    packFilter.frequency.value = 500;
    packGain = c.createGain();
    packGain.gain.value = 0;
    packFilter.connect(packGain).connect(master);
    packOscs = [
      [0.94, -12],
      [1.9, 9],
    ].map(([mult, detune]) => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 55 * (mult as number);
      o.detune.value = detune as number;
      o.connect(packFilter as BiquadFilterNode);
      o.start();
      return { osc: o, mult: mult as number };
    });

    // Wind and crowd share one loop of noise, filtered two ways.
    const noise = c.createBufferSource();
    noise.buffer = noiseBuffer(c, 2);
    noise.loop = true;
    windFilter = c.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 400;
    windGain = c.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(master);
    const crowdFilter = c.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 1100;
    crowdFilter.Q.value = 0.7;
    crowdGain = c.createGain();
    crowdGain.gain.value = 0;
    noise.connect(crowdFilter).connect(crowdGain).connect(master);
    noise.start();
  }

  /** White noise (UI code, not the sim, so Math.random is fine here). */
  function noiseBuffer(c: Ctx, seconds: number): AudioBuffer {
    const n = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** The crowd swells to `level` and settles back to its bed over a few seconds. */
  function swell(level: number) {
    if (!ctx || !crowdGain) return;
    const t = ctx.currentTime;
    crowd = Math.max(crowd, level);
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.setTargetAtTime(0.16 * crowd, t, 0.25);
    crowdGain.gain.setTargetAtTime(0.16 * CROWD_BED, t + 1.6, 1.2);
    setTimeout(() => {
      crowd = CROWD_BED;
    }, 1600);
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
    haptic(pattern);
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
    engine(speed, gas, pack) {
      if (!ctx || !engineGain || !filter) return;
      const t = ctx.currentTime;
      const e = engineTone(speed, gas);
      for (const { osc, mult } of oscs) osc.frequency.setTargetAtTime(e.freq * mult, t, 0.06);
      filter.frequency.setTargetAtTime(e.cutoff, t, 0.08);
      engineGain.gain.setTargetAtTime(e.gain, t, 0.1);
      for (const { osc, mult } of packOscs) osc.frequency.setTargetAtTime(e.freq * mult, t, 0.2);
      packFilter?.frequency.setTargetAtTime(350 + 500 * pack, t, 0.2);
      packGain?.gain.setTargetAtTime(0.07 * pack, t, 0.25);
      windFilter?.frequency.setTargetAtTime(300 + 900 * Math.min(1.2, speed), t, 0.2);
      windGain?.gain.setTargetAtTime(windLevel(speed), t, 0.2);
      if (crowdGain && crowd === 0) {
        crowd = CROWD_BED;
        crowdGain.gain.setTargetAtTime(0.16 * CROWD_BED, t, 0.5);
      }
    },
    idle() {
      if (!ctx || !engineGain) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0, t, 0.15);
      packGain?.gain.setTargetAtTime(0, t, 0.15);
      windGain?.gain.setTargetAtTime(0, t, 0.15);
      if (crowd === CROWD_BED) {
        crowdGain?.gain.setTargetAtTime(0, t, 0.6);
        crowd = 0;
      }
    },
    ui(kind) {
      const u = UI_TONES[kind];
      tone(u.freq, u.seconds, 'triangle', u.level);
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
          {
            const light = e.kind === 'side' || e.kind === 'rub' || e.kind === 'bump';
            crunch(light ? 0.15 : 0.3, light ? 0.25 : 0.4);
          }
          break;
        case 'blocked':
          if (e.reason === 'car') tone(220, 0.12, 'triangle', 0.1);
          break;
      }
      const cheer = crowdFor(e);
      if (cheer !== null) swell(cheer);
      const radio = radioFor(e, radioCount);
      if (radio) {
        radioCount++;
        say(radio);
      }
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
