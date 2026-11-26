/** Songs and the charts generated from them. Pure data; no audio or DOM. */

export type Side = 'left' | 'right';
export type Tier = 'snack' | 'lunch' | 'feast';
export const TIERS: Tier[] = ['snack', 'lunch', 'feast'];

/**
 * One section of a song. Every pattern is a string of 16th-note steps that loops over the section's bars.
 * lead: the drum part the player plays. B = BOOM (left drum), P = PIK (right drum), O = BIG (both drums),
 *   R = drumroll (whisk) start, K = balloon (knead) start, = = roll or balloon continues,
 *   S = simmer hold on BOOM, s = simmer hold on PIK, ~ = hold continues (the hold ends where the ~ run ends),
 *   X = hot pan on BOOM, Y = hot pan on PIK (don't press), . = rest.
 * kick, hat, clap, block: x = hit, . = rest.
 * bass, melody: 0-9 = a degree of the song's scale (0 is the lowest), - = hold the previous note, . = rest.
 */
export interface Section {
  bars: number;
  lead?: string;
  kick?: string;
  hat?: string;
  clap?: string;
  block?: string;
  bass?: string;
  melody?: string;
}

export interface Song {
  id: string;
  title: string;
  dish: string;
  bpm: number;
  /** Frequencies in Hz, lowest first; bass and melody index into it (bass an octave down). */
  scale: number[];
  sections: Section[];
  /** Hand fixes per tier: global 16th step → lead character (\".\" removes a note). */
  overrides?: Partial<Record<Tier, Record<number, string>>>;
}

export type Note =
  | { kind: 'tap'; side: Side; time: number; step: number }
  | { kind: 'big'; time: number; step: number }
  | { kind: 'roll'; time: number; end: number; step: number }
  /** Simmer: press at the head and keep holding until the end. */
  | { kind: 'hold'; side: Side; time: number; end: number; step: number }
  /** Knead: `need` presses of either drum before the end pop the dough. */
  | { kind: 'balloon'; time: number; end: number; need: number; step: number }
  /** Hot pan: pressing its drum near it singes the chef and breaks the combo. */
  | { kind: 'hotpan'; side: Side; time: number; step: number };

/** Notes that are graded (great, good or miss) and count toward score, combo and rank. */
export function isJudged(n: Note) { return n.kind === 'tap' || n.kind === 'big' || n.kind === 'hold'; }

export const STEPS_PER_BAR = 16;
export function stepSeconds(song: Song) { return 60 / song.bpm / 4; }
export function songSteps(song: Song) { return song.sections.reduce((n, s) => n + s.bars * STEPS_PER_BAR, 0); }
export function songSeconds(song: Song) { return songSteps(song) * stepSeconds(song); }

/** The character of a looping pattern at a section-local step. */
export function at(pattern: string | undefined, step: number) {
  return pattern ? pattern[step % pattern.length] ?? '.' : '.';
}

/** Which lead steps each tier keeps: Snack plays quarter notes, Lunch eighths, Feast everything. */
function keeps(tier: Tier, step: number) {
  return tier === 'feast' || step % (tier === 'snack' ? 4 : 2) === 0;
}

/** The lead line of the whole song for one tier, one character per global step, after thinning and overrides. */
export function leadLine(song: Song, tier: Tier): string[] {
  const line: string[] = [];
  for (const section of song.sections) {
    for (let i = 0; i < section.bars * STEPS_PER_BAR; i++) {
      let c = at(section.lead, i);
      if (c !== '=' && c !== '~' && c !== '.' && !keeps(tier, i)) c = '.';
      if (tier === 'snack') {
        // Snack is chops, whisks and kneads: BIGs become BOOMs, simmers become chops, hot pans go away.
        if (c === 'O' || c === 'S') c = 'B';
        else if (c === 's') c = 'P';
        else if (c === 'X' || c === 'Y') c = '.';
      }
      line.push(c);
    }
  }
  for (const [step, c] of Object.entries(song.overrides?.[tier] ?? {})) line[Number(step)] = c;
  return line;
}

/** The chart is read straight from the song's lead part, so every note sits exactly on the music. */
export function generateChart(song: Song, tier: Tier): Note[] {
  const dt = stepSeconds(song), line = leadLine(song, tier), notes: Note[] = [];
  for (let step = 0; step < line.length; step++) {
    const c = line[step], time = step * dt;
    if (c === 'B' || c === 'P') notes.push({ kind: 'tap', side: c === 'B' ? 'left' : 'right', time, step });
    else if (c === 'O') notes.push({ kind: 'big', time, step });
    else if (c === 'X' || c === 'Y') notes.push({ kind: 'hotpan', side: c === 'X' ? 'left' : 'right', time, step });
    else if (c === 'R' || c === 'K' || c === 'S' || c === 's') {
      const tail = c === 'S' || c === 's' ? '~' : '=';
      let last = step;
      while (line[last + 1] === tail) last++;
      const end = (last + 1) * dt;
      if (c === 'R') notes.push({ kind: 'roll', time, end, step });
      else if (c === 'K') notes.push({ kind: 'balloon', time, end, need: Math.max(3, Math.ceil((last + 1 - step) / 2)), step });
      else notes.push({ kind: 'hold', side: c === 'S' ? 'left' : 'right', time, end, step });
      step = last;
    }
  }
  return notes;
}
