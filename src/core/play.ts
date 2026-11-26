import type { Note, Side } from './chart';

/** Judgement windows in seconds, measured from the note's time on the song clock. */
export const WINDOWS = { great: 0.045, good: 0.09, bad: 0.135 } as const;
/** The second drum of a BIG note must land within this of the first. */
export const CHORD = 0.05;
/** Gauge share at which a song counts as cleared. */
export const CLEAR_LINE = 0.7;

export type Grade = 'great' | 'good' | 'miss';
export type Hit =
  | { type: 'judged'; note: number; grade: Grade; delta: number; side: Side }
  | { type: 'chord'; note: number; side: Side }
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
  private chord: { note: number; side: Side; time: number } | null = null;
  private readonly base: number;

  constructor(readonly notes: Note[]) {
    this.results = notes.map(() => null);
    const judged = notes.filter(n => n.kind !== 'roll').length;
    this.base = judged ? 1_000_000 / judged : 0;
  }

  get judgedCount() { return this.notes.filter(n => n.kind !== 'roll').length; }
  get cleared() { return this.gauge >= CLEAR_LINE; }
  get finished() { return this.cursor >= this.notes.length; }

  /** A drum press at song time t. Returns what it hit, or null when no note was near. */
  press(side: Side, t: number): Hit | null {
    this.tick(t);
    if (this.chord && this.chord.side !== side && t - this.chord.time <= CHORD) {
      const note = this.chord.note;
      this.chord = null;
      this.score += this.base / 2 * this.bonus();
      return { type: 'chord', note, side };
    }
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i]!;
      if (n.time - t > WINDOWS.bad) break;
      if (n.kind === 'roll' && t >= n.time && t <= n.end) {
        this.rollHits++;
        this.score += 100;
        return { type: 'roll', note: i, side };
      }
    }
    // The nearest unjudged note this drum can play; failing that, the nearest of the other drum is a miss.
    let best = -1, wrong = -1;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i]!;
      if (n.time - t > WINDOWS.bad) break;
      if (n.kind === 'roll' || this.results[i] !== null || grade(t - n.time) === null) continue;
      const fits = n.kind === 'big' || n.side === side;
      const target = fits ? best : wrong;
      if (target < 0 || Math.abs(t - n.time) < Math.abs(t - this.notes[target]!.time)) {
        if (fits) best = i; else wrong = i;
      }
    }
    const i = best >= 0 ? best : wrong;
    if (i < 0) return null;
    const note = this.notes[i]!, delta = t - note.time;
    const g = best >= 0 ? grade(delta)! : 'miss';
    this.judge(i, g);
    if (note.kind === 'big' && g !== 'miss') {
      this.chord = { note: i, side, time: t };
      this.score -= this.base / 2 * (g === 'great' ? 1 : 0.5) * this.bonus();
    }
    return { type: 'judged', note: i, grade: g, delta, side };
  }

  /** Settles notes that scrolled past their window without a press. Returns the indices that were missed. */
  tick(t: number): number[] {
    const missed: number[] = [];
    if (this.chord && t - this.chord.time > CHORD) this.chord = null;
    for (let i = this.cursor; i < this.notes.length && this.notes[i]!.time < t; i++) {
      const n = this.notes[i]!;
      if (n.kind !== 'roll' && this.results[i] === null && t - n.time > WINDOWS.bad) { this.judge(i, 'miss'); missed.push(i); }
    }
    while (this.cursor < this.notes.length) {
      const n = this.notes[this.cursor]!;
      if (n.kind === 'roll' ? t <= n.end : this.results[this.cursor] === null) break;
      this.cursor++;
    }
    return missed;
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
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.score += this.base * (g === 'great' ? 1 : 0.5) * this.bonus();
    this.gauge = Math.min(1, this.gauge + (g === 'great' ? 1.25 : 0.75) / n);
  }

  /** S/A/B/C, or a full combo. */
  get rank() {
    if (this.counts.miss === 0 && this.counts.great + this.counts.good === this.judgedCount) return 'FULL COMBO';
    const acc = (this.counts.great + this.counts.good / 2) / Math.max(1, this.judgedCount);
    return acc >= 0.9 ? 'S' : acc >= 0.75 ? 'A' : acc >= 0.55 ? 'B' : 'C';
  }
}
