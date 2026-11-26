/** Songs and the charts generated from them. Pure data; no audio or DOM. */

export type Side = 'left' | 'right';
export type Tier = 'snack' | 'lunch' | 'feast';
export const TIERS: Tier[] = ['snack', 'lunch', 'feast'];

/**
 * One section of a song. Every pattern is a string of 16th-note steps that loops over the section's bars.
 * lead: the drum part the player plays. B = BOOM (left drum), P = PIK (right drum), O = BIG (both drums),
 *   R = drumroll start, = = drumroll continues, . = rest.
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
  | { kind: 'roll'; time: number; end: number; step: number };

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
      if (c !== '=' && c !== '.' && !keeps(tier, i)) c = '.';
      if (tier === 'snack' && c === 'O') c = 'B';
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
    else if (c === 'R') {
      let last = step;
      while (line[last + 1] === '=') last++;
      notes.push({ kind: 'roll', time, end: (last + 1) * dt, step });
      step = last;
    }
  }
  return notes;
}
