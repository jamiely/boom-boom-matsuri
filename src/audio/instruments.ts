/** Synthesized festival-kitchen instruments. Each schedules onto any context at an absolute time. */

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ctx: BaseAudioContext) {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 1;
    for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = seed / 1073741823.5 - 1; }
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

function envelope(ctx: BaseAudioContext, out: AudioNode, at: number, peak: number, decay: number, attack = 0.002) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  gain.connect(out);
  return gain;
}

function burst(ctx: BaseAudioContext, out: AudioNode, at: number, peak: number, decay: number, type: BiquadFilterType, freq: number, q = 1) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
  src.connect(filter).connect(envelope(ctx, out, at, peak, decay));
  src.start(at, Math.random() * 0.5); src.stop(at + decay + 0.05);
}

function osc(ctx: BaseAudioContext, out: AudioNode, at: number, type: OscillatorType, from: number, to: number, glide: number, peak: number, decay: number, attack = 0.002) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + glide);
  o.connect(envelope(ctx, out, at, peak, decay, attack));
  o.start(at); o.stop(at + attack + decay + 0.02);
}

/** BOOM: a deep festival drum, body plus skin slap, layered with a knife thwack on a board. */
export function boom(ctx: BaseAudioContext, out: AudioNode, at: number, v = 1) {
  osc(ctx, out, at, 'sine', 150, 52, 0.12, 0.9 * v, 0.42);
  osc(ctx, out, at, 'triangle', 300, 90, 0.05, 0.35 * v, 0.12);
  burst(ctx, out, at, 0.5 * v, 0.05, 'bandpass', 1800, 1.2);
  burst(ctx, out, at, 0.25 * v, 0.18, 'lowpass', 400);
}

/** PIK: a bright rim click layered with a spatula tap on the griddle. */
export function pik(ctx: BaseAudioContext, out: AudioNode, at: number, v = 1) {
  osc(ctx, out, at, 'square', 1250, 900, 0.02, 0.22 * v, 0.06);
  osc(ctx, out, at, 'sine', 2600, 2400, 0.03, 0.18 * v, 0.12);
  burst(ctx, out, at, 0.45 * v, 0.035, 'highpass', 3500);
  osc(ctx, out, at, 'triangle', 420, 380, 0.05, 0.25 * v, 0.09);
}

/** A sizzle: filtered noise, the hi-hat of the kitchen kit. */
export function sizzle(ctx: BaseAudioContext, out: AudioNode, at: number, v = 1, long = false) {
  burst(ctx, out, at, 0.16 * v, long ? 0.22 : 0.05, 'highpass', 7000);
}

export function kick(ctx: BaseAudioContext, out: AudioNode, at: number, v = 1) {
  osc(ctx, out, at, 'sine', 120, 45, 0.09, 0.8 * v, 0.28);
}

/** A pot-lid clap. */
export function clap(ctx: BaseAudioContext, out: AudioNode, at: number, v = 1) {
  for (const d of [0, 0.011, 0.022]) burst(ctx, out, at + d, 0.28 * v, 0.06, 'bandpass', 1400, 0.8);
  burst(ctx, out, at + 0.03, 0.12 * v, 0.25, 'bandpass', 5200, 3);
}

/** A wooden-spoon block. */
export function block(ctx: BaseAudioContext, out: AudioNode, at: number, v = 1) {
  osc(ctx, out, at, 'sine', 900, 860, 0.03, 0.35 * v, 0.08);
}

export function bass(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, length: number) {
  const o = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.value = freq;
  filter.type = 'lowpass'; filter.Q.value = 4;
  filter.frequency.setValueAtTime(1400, at); filter.frequency.exponentialRampToValueAtTime(220, at + 0.18);
  gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.28, at + 0.01);
  gain.gain.setTargetAtTime(0.0001, at + Math.max(0.05, length - 0.03), 0.03);
  o.connect(filter).connect(gain).connect(out);
  o.start(at); o.stop(at + length + 0.2);
}

/** A plucked three-string lead with a festival-flute shimmer on long notes. */
export function pluck(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, length: number) {
  const o = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.value = freq;
  filter.type = 'lowpass'; filter.frequency.setValueAtTime(5000, at); filter.frequency.exponentialRampToValueAtTime(700, at + 0.25);
  gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.13, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.min(1.2, 0.25 + length));
  o.connect(filter).connect(gain).connect(out);
  o.start(at); o.stop(at + 1.3);
  if (length >= 0.25) {
    const flute = ctx.createOscillator(), vib = ctx.createOscillator(), depth = ctx.createGain(), fg = ctx.createGain();
    flute.type = 'sine'; flute.frequency.value = freq * 2;
    vib.frequency.value = 5.5; depth.gain.value = 14;
    vib.connect(depth).connect(flute.detune);
    fg.gain.setValueAtTime(0.0001, at); fg.gain.exponentialRampToValueAtTime(0.05, at + 0.08);
    fg.gain.setTargetAtTime(0.0001, at + length, 0.06);
    flute.connect(fg).connect(out);
    flute.start(at); vib.start(at); flute.stop(at + length + 0.4); vib.stop(at + length + 0.4);
  }
}

/** A knead squish: a soft thud plus a short upward chirp at `freq`, so successive presses climb. */
export function squish(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number) {
  osc(ctx, out, at, 'sine', 110, 60, 0.08, 0.5, 0.14);
  burst(ctx, out, at, 0.25, 0.06, 'lowpass', 900);
  osc(ctx, out, at, 'triangle', freq, freq * 1.5, 0.06, 0.22, 0.09);
}

/** A deflating raspberry: a buzzy saw sliding down through a low filter. */
export function raspberry(ctx: BaseAudioContext, out: AudioNode, at: number) {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(220, at); o.frequency.exponentialRampToValueAtTime(70, at + 0.55);
  f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 6;
  o.connect(f).connect(envelope(ctx, out, at, 0.25, 0.6, 0.02));
  o.start(at); o.stop(at + 0.7);
}

/** A crowd \"hey!\": three detuned saws through a moving formant. */
export function hey(ctx: BaseAudioContext, out: AudioNode, at: number, v = 1) {
  for (const d of [0.96, 1, 1.05]) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(190 * d, at); o.frequency.exponentialRampToValueAtTime(240 * d, at + 0.18);
    f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(700, at); f.frequency.exponentialRampToValueAtTime(1600, at + 0.2);
    o.connect(f).connect(envelope(ctx, out, at, 0.12 * v, 0.24, 0.02));
    o.start(at); o.stop(at + 0.3);
  }
}
