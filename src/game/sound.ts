// All sounds, made in the browser with Web Audio: there are no audio files to load.
import type { Craft } from "./player";

/** Engines: wave, pitch in Hz at rest and at top speed, lowpass cutoff in Hz, loudness. */
const ENGINES: Record<Craft | "abra", [wave: OscillatorType, low: number, high: number, cut: number, loud: number]> = {
  scooter: ["triangle", 130, 480, 1500, 0.07],
  car: ["sawtooth", 42, 170, 600, 0.13],
  boat: ["sawtooth", 34, 110, 420, 0.15],
  abra: ["square", 24, 40, 260, 0.13],
};
/** What the player is doing that can be heard. `step` counts footsteps; pace and wind run from 0 to 1. */
export type Noise = { step: number; engine: { craft: Craft | "abra"; pace: number } | null; thrust: boolean; wind: number };

export function createSound() {
  let ctx: AudioContext | undefined, muted = false, step = 0;
  let out: GainNode, hiss: AudioBuffer, engine: OscillatorNode, cut: BiquadFilterNode, hum: GainNode, water: GainNode, air: GainNode;

  function build() {
    ctx = new AudioContext();
    out = new GainNode(ctx, { gain: muted ? 0 : 1 });
    out.connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const loop = (type: BiquadFilterType, frequency: number) => {
      const source = new AudioBufferSourceNode(ctx!, { buffer: hiss, loop: true }), gain = new GainNode(ctx!, { gain: 0 });
      source.connect(new BiquadFilterNode(ctx!, { type, frequency })).connect(gain).connect(out);
      source.start();
      return gain;
    };
    water = loop("lowpass", 420);
    air = loop("bandpass", 700);
    engine = new OscillatorNode(ctx);
    cut = new BiquadFilterNode(ctx, { type: "lowpass" });
    hum = new GainNode(ctx, { gain: 0 });
    engine.connect(cut).connect(hum).connect(out);
    engine.start();
  }
  // Browsers only allow sound after a tap, click or key, and phones stop it again after a call.
  const wake = () => {
    if (!ctx) build();
    if (ctx!.state !== "running" && !document.hidden) ctx!.resume().catch(() => {});
  };
  const seen = () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); };
  const off = new AbortController();
  for (const e of ["pointerup", "keydown"]) addEventListener(e, wake, { signal: off.signal });
  document.addEventListener("visibilitychange", seen, { signal: off.signal });

  const ease = (p: AudioParam, v: number, time = 0.08) => p.setTargetAtTime(v, ctx!.currentTime, time);
  /** Plays `source` once through a gain that fades out over `length` seconds. */
  function once(source: AudioScheduledSourceNode, through: AudioNode, loud: number, length: number, delay = 0) {
    const t = ctx!.currentTime + delay, gain = new GainNode(ctx!, { gain: 0 });
    gain.gain.setValueAtTime(loud, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    through.connect(gain).connect(out);
    source.start(t);
    source.stop(t + length);
  }
  const running = () => ctx?.state === "running"; // anything else would pile up and play all at once later
  function notes(wave: OscillatorType, loud: number, length: number, ...pitches: number[]) {
    if (running()) pitches.forEach((frequency, i) => { const o = new OscillatorNode(ctx!, { type: wave, frequency }); once(o, o, loud, length, i * 0.09); });
  }
  function puff(frequency: number, loud: number, length: number) {
    if (!running()) return;
    const source = new AudioBufferSourceNode(ctx!, { buffer: hiss, loop: true, playbackRate: 0.8 + Math.random() * 0.4 });
    once(source, source.connect(new BiquadFilterNode(ctx!, { type: "lowpass", frequency })), loud, length);
  }

  return {
    coin: () => notes("square", 0.05, 0.16, 988, 1319),
    reward: () => notes("square", 0.05, 0.22, 659, 784, 988, 1319),
    bought: () => notes("triangle", 0.16, 0.35, 523, 659, 784, 1047),
    pay: () => notes("triangle", 0.14, 0.2, 440, 330),
    fail: () => notes("sawtooth", 0.06, 0.28, 220, 165),
    splash: () => puff(1400, 0.5, 0.8),
    crash() { puff(900, 0.8, 0.45); notes("square", 0.12, 0.25, 70); },
    /** Follows the player. `shore` is how much water is around, from 0 to 1. */
    update({ step: now, engine: on, thrust, wind }: Noise, shore: number) {
      if (now !== step) puff(500, 0.4, 0.09);
      step = now;
      if (!running()) return;
      ease(water.gain, 0.03 + shore * 0.2, 0.8);
      ease(air.gain, thrust ? 0.4 : wind * 0.16);
      if (on) {
        const [wave, low, high, cutoff, loud] = ENGINES[on.craft];
        if (engine.type !== wave) engine.type = wave;
        ease(engine.frequency, low + (high - low) * on.pace);
        ease(cut.frequency, cutoff);
        ease(hum.gain, loud * (0.45 + 0.55 * on.pace));
      } else ease(hum.gain, 0);
    },
    setMuted(v: boolean) {
      muted = v;
      if (ctx) ease(out.gain, Number(!v), 0.02);
    },
    stop() {
      off.abort();
      ctx?.close();
    },
  };
}
