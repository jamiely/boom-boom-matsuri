import { isJudged, type Note, type Side } from './chart';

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
/** A simmer released this close to its end still counts as held to the end. */
export const HOLD_SLACK = 0.12;
/** Pressing a hot pan's drum this close to it singes the chef. */
export const HOT = 0.09;

export type Grade = 'great' | 'good' | 'miss';
export type Hit =
  | { type: 'judged'; note: number; grade: Grade; delta: number; side: Side }
  /** The first drum of a BIG note: nothing counts until the other drum completes it. */
  | { type: 'half'; note: number; side: Side }
  | { type: 'chord'; note: number; grade: Grade; side: Side }
  | { type: 'roll'; note: number; side: Side }
  /** A simmer head pressed on time: the grade is kept until the hold ends or is let go. */
  | { type: 'simmer'; note: number; grade: Grade; side: Side }
  /** A knead press; `popped` on the press that finishes the dough. */
  | { type: 'knead'; note: number; count: number; need: number; popped: boolean; side: Side }
  /** A press on a hot pan: the combo breaks, nothing else counts. */
  | { type: 'singed'; note: number; side: Side };

/** What a release did: finished a simmer, or let it boil over. */
export type Release = { type: 'simmered'; note: number; grade: Grade } | { type: 'boiled'; note: number };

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
  /** The simmer being held, with its head grade. */
  holding: { note: number; side: Side; grade: Grade } | null = null;
  /** Presses so far per balloon note, and the balloons that popped. */
  readonly kneads = new Map<number, number>();
  readonly popped = new Set<number>();
  /** Hot pans the player touched. */
  readonly singed = new Set<number>();
  /** Simmers finished by a frame (not a release) since the last tick; the game reads them for its effects. */
  simmered: number[] = [];
  /** First note that may still be judged; everything before it is settled. */
  cursor = 0;
  /** A BIG note waiting for its second drum. */
  private pending: { note: number; side: Side; time: number; delta: number } | null = null;
  private readonly base: number;
  readonly judgedCount: number;

  constructor(readonly notes: Note[]) {
    this.results = notes.map(() => null);
    this.judgedCount = notes.filter(isJudged).length;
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
      // A first drum the other drum never joined is dropped, not judged: the BIG stays open, so a stray roll mash just
      // before it cannot use it up. It is missed only when its own window closes.
      if (t - p.time > CHORD) this.pending = null;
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
      if (!isJudged(n) || this.results[i] !== null || i === this.pending?.note || i === this.holding?.note || grade(t - n.time) === null) continue;
      const fits = n.kind === 'big' || ('side' in n && n.side === side);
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
      const after = roll >= 0 && n.time >= (this.notes[roll] as Extract<Note, { kind: 'roll' | 'balloon' }>).end;
      if (g === 'great' || (g === 'good' && (roll < 0 || after))) return this.hitNote(best, side, t);
    }
    if (roll >= 0) {
      const r = this.notes[roll]!;
      if (r.kind === 'balloon') {
        if (this.popped.has(roll)) return null;
        const count = (this.kneads.get(roll) ?? 0) + 1, popped = count >= r.need;
        this.kneads.set(roll, count);
        this.score += 100;
        if (popped) { this.popped.add(roll); this.score += 2000; }
        return { type: 'knead', note: roll, count, need: r.need, popped, side };
      }
      this.rollHits++;
      this.score += 100;
      return { type: 'roll', note: roll, side };
    }
    if (best < 0) {
      const pan = this.hotPan(side, t);
      if (pan >= 0) {
        this.singed.add(pan);
        this.combo = 0;
        return { type: 'singed', note: pan, side };
      }
    }
    const i = best >= 0 && (wrong < 0 || Math.abs(t - this.notes[best]!.time) <= Math.abs(t - this.notes[wrong]!.time)) ? best : wrong;
    if (i < 0) return null;
    if (i === best) return this.hitNote(best, side, t);
    this.judge(i, 'miss');
    return { type: 'judged', note: i, grade: 'miss', delta: t - this.notes[i]!.time, side };
  }

  /** Settles notes (and an unfinished BIG) whose windows closed more than LATE ago. Returns the missed indices. */
  tick(t: number): number[] { return this.settle(t, LATE); }

  /** A drum let go at song time t. Only matters while a simmer is held on that drum. */
  release(side: Side, t: number): Release | null {
    const h = this.holding;
    if (!h || h.side !== side) return null;
    const n = this.notes[h.note] as Extract<Note, { kind: 'hold' }>;
    this.holding = null;
    if (t >= n.end - HOLD_SLACK) { this.judge(h.note, h.grade); return { type: 'simmered', note: h.note, grade: h.grade }; }
    this.judge(h.note, 'miss');
    return { type: 'boiled', note: h.note };
  }

  private settle(t: number, grace: number): number[] {
    const missed: number[] = [];
    if (this.pending && t - this.pending.time > CHORD + grace) this.pending = null;
    const h = this.holding;
    // A simmer held to its end finishes on its own; the player may let go any time after.
    if (h && t >= (this.notes[h.note] as Extract<Note, { kind: 'hold' }>).end) {
      this.holding = null;
      this.judge(h.note, h.grade);
      this.simmered.push(h.note);
    }
    for (let i = this.cursor; i < this.notes.length && this.notes[i]!.time < t; i++) {
      const n = this.notes[i]!;
      if (isJudged(n) && this.results[i] === null && i !== this.pending?.note && i !== this.holding?.note && t - n.time > WINDOWS.bad + grace) {
        this.judge(i, 'miss'); missed.push(i);
      }
    }
    while (this.cursor < this.notes.length) {
      const n = this.notes[this.cursor]!;
      const open = n.kind === 'roll' || n.kind === 'balloon' ? t < n.end + grace
        : n.kind === 'hotpan' ? t - n.time <= HOT + grace
          : this.results[this.cursor] === null;
      if (open) break;
      this.cursor++;
    }
    return missed;
  }

  /** An untouched hot pan on this drum within reach of t. */
  private hotPan(side: Side, t: number) {
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i]!;
      if (n.time - t > HOT) break;
      if (n.kind === 'hotpan' && n.side === side && !this.singed.has(i) && Math.abs(t - n.time) <= HOT) return i;
    }
    return -1;
  }

  /** The roll running at t; its end is exclusive. */
  private activeRoll(t: number) {
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i]!;
      if (n.time > t) break;
      if ((n.kind === 'roll' || n.kind === 'balloon') && t < n.end) return i;
    }
    return -1;
  }

  private hitNote(i: number, side: Side, t: number): Hit {
    const n = this.notes[i]!, delta = t - n.time, g = grade(delta)!;
    if (n.kind === 'big' && g !== 'miss') {
      this.pending = { note: i, side, time: t, delta };
      return { type: 'half', note: i, side };
    }
    if (n.kind === 'hold' && g !== 'miss') {
      this.holding = { note: i, side, grade: g };
      return { type: 'simmer', note: i, grade: g, side };
    }
    this.judge(i, g);
    return { type: 'judged', note: i, grade: g, delta, side };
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
    if (this.counts.miss === 0 && this.singed.size === 0 && this.counts.great + this.counts.good === this.judgedCount) return 'FULL COMBO';
    const acc = (this.counts.great + this.counts.good / 2) / Math.max(1, this.judgedCount);
    return acc >= 0.9 ? 'S' : acc >= 0.75 ? 'A' : acc >= 0.55 ? 'B' : 'C';
  }
}
