import { STEPS_PER_BAR, at, stepSeconds, songSeconds, type Song } from '../core/chart';
import * as inst from './instruments';

/** Holds of a melodic pattern: how many steps a note at step i lasts ('-' extends it). */
function length(pattern: string, i: number, total: number) {
  let n = 1;
  while (i + n < total && at(pattern, i + n) === '-') n++;
  return n;
}

type Event = (ctx: BaseAudioContext, master: AudioNode, guide: AudioNode, t: number) => void;

/** Every sound of the song as (time, scheduler) pairs. */
function events(song: Song): { time: number; play: Event }[] {
  const list: { time: number; play: Event }[] = [];
  const add = (time: number, play: Event) => list.push({ time, play });
  const dt = stepSeconds(song);
  let base = 0;
  for (const s of song.sections) {
    const total = s.bars * STEPS_PER_BAR;
    for (let i = 0; i < total; i++) {
      const time = (base + i) * dt;
      if (at(s.kick, i) === 'x') add(time, (c, m, _g, t) => inst.kick(c, m, t));
      if (at(s.hat, i) === 'x') { const long = i % 8 === 6; add(time, (c, m, _g, t) => inst.sizzle(c, m, t, 1, long)); }
      if (at(s.clap, i) === 'x') add(time, (c, m, _g, t) => inst.clap(c, m, t));
      if (at(s.block, i) === 'x') add(time, (c, m, _g, t) => inst.block(c, m, t));
      const lead = at(s.lead, i);
      if (lead === 'B' || lead === 'O') add(time, (c, _m, g, t) => inst.boom(c, g, t));
      if (lead === 'P' || lead === 'O') add(time, (c, _m, g, t) => inst.pik(c, g, t));
      if (lead === 'R' || lead === '=') add(time, (c, _m, g, t) => inst.sizzle(c, g, t, 2));
      const b = at(s.bass, i);
      if (/\d/.test(b)) { const f = song.scale[Number(b)]! / 4, l = length(s.bass!, i, total) * dt; add(time, (c, m, _g, t) => inst.bass(c, m, t, f, l)); }
      const n = at(s.melody, i);
      if (/\d/.test(n)) { const f = song.scale[Number(n)]!, l = length(s.melody!, i, total) * dt; add(time, (c, m, _g, t) => inst.pluck(c, m, t, f, l)); }
    }
    base += total;
  }
  return list;
}

const CHUNK = 2, TAIL = 1.5;

/**
 * Renders the whole backing track once into a buffer, so the song clock is sample-exact and a slow frame can never
 * make the music stutter. The lead drum part is included quietly as a guide; the player's hits are live sounds.
 *
 * Chromium processes every connected node for the whole length of an offline render, even before it starts, so one
 * context for the whole song costs nodes × duration (55 s for this song). Rendering 2-second chunks, each with a tail
 * for ringing notes, and summing them keeps it linear.
 */
export async function renderSong(song: Song, sampleRate = 48000): Promise<AudioBuffer> {
  const seconds = songSeconds(song) + TAIL;
  const length = Math.ceil(seconds * sampleRate);
  const mix = [new Float32Array(length), new Float32Array(length)];
  const all = events(song);
  const chunks: Promise<void>[] = [];
  for (let start = 0; start < songSeconds(song); start += CHUNK) {
    const inChunk = all.filter(e => e.time >= start && e.time < start + CHUNK);
    if (!inChunk.length) continue;
    const ctx = new OfflineAudioContext(2, Math.ceil((CHUNK + TAIL) * sampleRate), sampleRate);
    const master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    const guide = ctx.createGain(); guide.gain.value = 0.22; guide.connect(master);
    for (const e of inChunk) e.play(ctx, master, guide, e.time - start + 0.001);
    const offset = Math.round(start * sampleRate);
    chunks.push(ctx.startRendering().then(buffer => {
      for (let ch = 0; ch < 2; ch++) {
        const src = buffer.getChannelData(ch), dst = mix[ch]!;
        for (let i = 0; i < src.length && offset + i < length; i++) dst[offset + i]! += src[i]!;
      }
    }));
  }
  await Promise.all(chunks);
  // Soft-clip the sum instead of a compressor, which cannot run across chunk boundaries.
  const out = new AudioBuffer({ numberOfChannels: 2, length, sampleRate });
  for (let ch = 0; ch < 2; ch++) {
    const data = mix[ch]!;
    for (let i = 0; i < length; i++) data[i] = Math.tanh(data[i]! * 1.2) / 1.2;
    out.copyToChannel(data, ch);
  }
  return out;
}
