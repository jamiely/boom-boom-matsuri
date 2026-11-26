import type { Note, Side } from './chart';

/** One input of the perfect bot: a press or a release of one drum at song time `time`. */
export interface BotInput { time: number; side: Side; down: boolean }

/** Mash rate on rolls and balloons, in seconds per press. */
export const MASH = 0.06;

/**
 * Every input a perfect player makes for a chart, in time order: taps on the beat, BIGs as a 10 ms chord, whisks and
 * kneads mashed with alternating drums, simmers held to their end, hot pans left alone. Tests use it to prove each
 * chart can be full-combo'd; the attract bot plays it through the real judge.
 */
export function botInputs(notes: Note[]): BotInput[] {
  const out: BotInput[] = [];
  const tap = (time: number, side: Side) => { out.push({ time, side, down: true }, { time: time + 0.03, side, down: false }); };
  for (const n of notes) {
    if (n.kind === 'tap') tap(n.time, n.side);
    else if (n.kind === 'big') { tap(n.time, 'left'); tap(n.time + 0.01, 'right'); }
    else if (n.kind === 'hold') out.push({ time: n.time, side: n.side, down: true }, { time: n.end + 0.02, side: n.side, down: false });
    else if (n.kind === 'roll' || n.kind === 'balloon') {
      for (let k = 0, t = n.time; t < n.end - 0.02; k++, t = n.time + k * MASH) tap(t, k % 2 ? 'right' : 'left');
    }
  }
  return out.sort((a, b) => a.time - b.time || Number(b.down) - Number(a.down));
}
