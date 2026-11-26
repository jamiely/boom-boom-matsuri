import type { Note, Side } from './chart';

/** Judgement windows in seconds, measured from the note's time on the song clock. */
export const WINDOWS = { great: 0.045, good: 0.09, bad: 0.135 } as const;
/** The second drum of a BIG note must land within this of the first. */
export const CHORD = 0.05;
/**
 * How long a frame waits before settling a note as missed, past its window. Chromium dispatches queued input before
 * each animation frame, so a press that happened before a frame is handled before that frame settles; this margin
 * covers a press the OS delivers a little late. Presses themselves settle earlier notes by their own timestamp, so
 * misses always land in song order whatever the grace.
 */
export const LATE = 0.05;
/** Gauge share at which a song counts as cleared. */
export const CLEAR_LINE = 0.7;

export type Grade = 'great' | 'good' | 'miss';
export type Hit =
  | { type: 'judged'; note: number; grade: Grade; delta: number; side: Side }
  /** The first drum of a BIG note: nothing counts until the other drum completes it. */
  | { type: 'half'; note: number; side: Side }
  | { type: 'chord'; note: number; grade: Grade; side: Side }
  | { type: 'roll'; note: number; side: Side };

export function grade(delta: number): Grade | null {
  const d = Math.abs(delta);
  if (d <= WINDOWS.great) return 'great';
  if (d <= WINDOWS.good) return 'good';
  if (d <= WINDOWS.bad) return 'miss';
  return null;
}

/**
 * One play of one chart. Every time is song time in seconds (already corrected for the calibrated input offset),
 * so judging never depends on when a frame was drawn. A retry is a new Play.
 */
export class Play {
  readonly results: (Grade | null)[];
  score = 0;
  combo = 0;
  maxCombo = 0;
  gauge = 0;
  rollHits = 0;
  counts = { great: 0, good: 0, miss: 0 };
  /** First note that may still be judged; everything before it is settled. */
  cursor = 0;
  /** A BIG note waiting for its second drum. */
  private pending: { note: number; side: Side; time: number; delta: number } | null = null;
  private readonly base: number;
  readonly judgedCount: number;

  constructor(readonly notes: Note[]) {
    this.results = notes.map(() => null);
    this.judgedCount = notes.filter(n => n.kind !== 'roll').length;
    this.base = this.judgedCount ? 1_000_000 / this.judgedCount : 0;
  }

  get cleared() { return this.gauge >= CLEAR_LINE; }
  get finished() { return this.cursor >= this.notes.length; }

  /** A drum press at song time t (from its event timestamp). Returns what it hit, or null when no note was near. */
  press(side: Side, t: number): Hit | null {
    // Settle by the press's own time first: a note whose window closed before this press is missed before the press
    // is judged, so a miss can never reset a combo the press just started.
    this.settle(t, 0);
    const p = this.pending;
    if (p) {
      if (t - p.time > CHORD) this.settlePending();
      else if (side !== p.side) {
        this.pending = null;
        const delta = Math.abs(t - this.notes[p.note]!.time) > Math.abs(p.delta) ? t - this.notes[p.note]!.time : p.delta;
        const g = grade(delta) ?? 'miss';
        this.judge(p.note, g);
        return { type: 'chord', note: p.note, grade: g, side };
      }
    }
    // The nearest unjudged note this drum can play, and the nearest of the other drum.
    let best = -1, wrong = -1;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i]!;
      if (n.time - t > WINDOWS.bad) break;
      if (n.kind === 'roll' || this.results[i] !== null || i === this.pending?.note || grade(t - n.time) === null) continue;
      const fits = n.kind === 'big' || n.side === side;
      const current = fits ? best : wrong;
      if (current < 0 || Math.abs(t - n.time) < Math.abs(t - this.notes[current]!.time)) {
        if (fits) best = i; else wrong = i;
      }
    }
    const roll = this.activeRoll(t);
    // A note on time wins over a running roll: a GREAT always, a GOOD when the note comes after the roll ends (the
    // player is reaching for it), so mashing is not stolen by notes in the middle of a roll.
    if (best >= 0) {
      const n = this.notes[best]!, g = grade(t - n.time)!;
      const after = roll >= 0 && n.time >= (this.notes[roll] as Extract<Note, { kind: 'roll' }>).end;
      if (g === 'great' || (g === 'good' && (roll < 0 || after))) return this.hitNote(best, side, t);
    }
    if (roll >= 0) {
      this.rollHits++;
      this.score += 100;
      return { type: 'roll', note: roll, side };
    }
    const i = best >= 0 && (wrong < 0 || Math.abs(t - this.notes[best]!.time) <= Math.abs(t - this.notes[wrong]!.time)) ? best : wrong;
    if (i < 0) return null;
    if (i === best) return this.hitNote(best, side, t);
    this.judge(i, 'miss');
    return { type: 'judged', note: i, grade: 'miss', delta: t - this.notes[i]!.time, side };
  }

  /** Settles notes (and an unfinished BIG) whose windows closed more than LATE ago. Returns the missed indices. */
  tick(t: number): number[] { return this.settle(t, LATE); }

  private settle(t: number, grace: number): number[] {
    const missed: number[] = [];
    if (this.pending && t - this.pending.time > CHORD + grace) { missed.push(this.pending.note); this.settlePending(); }
    for (let i = this.cursor; i < this.notes.length && this.notes[i]!.time < t; i++) {
      const n = this.notes[i]!;
      if (n.kind !== 'roll' && this.results[i] === null && i !== this.pending?.note && t - n.time > WINDOWS.bad + grace) {
        this.judge(i, 'miss'); missed.push(i);
      }
    }
    while (this.cursor < this.notes.length) {
      const n = this.notes[this.cursor]!;
      if (n.kind === 'roll' ? t < n.end + grace : this.results[this.cursor] === null) break;
      this.cursor++;
    }
    return missed;
  }

  /** The roll running at t; its end is exclusive. */
  private activeRoll(t: number) {
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i]!;
      if (n.time > t) break;
      if (n.kind === 'roll' && t < n.end) return i;
    }
    return -1;
  }

  private hitNote(i: number, side: Side, t: number): Hit {
    const n = this.notes[i]!, delta = t - n.time, g = grade(delta)!;
    if (n.kind === 'big' && g !== 'miss') {
      this.pending = { note: i, side, time: t, delta };
      return { type: 'half', note: i, side };
    }
    this.judge(i, g);
    return { type: 'judged', note: i, grade: g, delta, side };
  }

  /** A BIG played with one drum is not a BIG: it is a miss. */
  private settlePending() {
    if (!this.pending) return;
    this.judge(this.pending.note, 'miss');
    this.pending = null;
  }

  private bonus() { return 1 + Math.min(10, Math.floor(this.combo / 10)) / 100; }

  private judge(i: number, g: Grade) {
    this.results[i] = g;
    this.counts[g]++;
    const n = this.judgedCount;
    if (g === 'miss') {
      this.combo = 0;
      this.gauge = Math.max(0, this.gauge - 1.5 / n);
      return;
    }
    this.score += this.base * (g === 'great' ? 1 : 0.5) * this.bonus();
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.gauge = Math.min(1, this.gauge + (g === 'great' ? 1.25 : 0.75) / n);
  }

  /** S/A/B/C, or a full combo. */
  get rank() {
    if (this.counts.miss === 0 && this.counts.great + this.counts.good === this.judgedCount) return 'FULL COMBO';
    const acc = (this.counts.great + this.counts.good / 2) / Math.max(1, this.judgedCount);
    return acc >= 0.9 ? 'S' : acc >= 0.75 ? 'A' : acc >= 0.55 ? 'B' : 'C';
  }
}
