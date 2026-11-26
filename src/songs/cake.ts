import type { Song } from '../core/chart';

/** C major, full diatonic colour; original rising fanfares, not a birthday standard. */
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16].map(s => 261.63 * 2 ** (s / 12));

export const cake: Song = {
  id: 'cake',
  title: 'Birthday Cake Finale',
  dish: 'festival cake',
  bpm: 170,
  scale: SCALE,
  sections: [
    { bars: 2, block: 'x...x...x...x...', hat: '..x...x...x...x.' },
    // Intro: a rising invitation to the last stall of the night.
    {
      bars: 2, lead: 'B...P...O...P...', kick: 'x...x...x...x...', clap: '....x.......x...',
      bass: '0...4...0...4...', melody: '0---2---4---7---' + '5---6---8---9---',
    },
    // Verse: beat the batter. Single grace-note pairs, not sustained 16ths.
    {
      bars: 8, lead: 'B.P.B...P.B.O...' + 'B.P.BP..O...P...',
      kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...',
      bass: '0...4...2...4...' + '5...2...3...4...',
      melody: '4-7-6-4-2---0---' + '3-5-4-2-1---4---',
    },
    // Knead: a long mash, then a full beat to lift the bowl.
    { bars: 2, lead: 'K===========....', kick: 'x...x...x...x...', block: '..x...x...x...x.', bass: '3-------4-------', melody: '3-4-5-6-8---7---' },
    // Chorus: big flips mark the fanfare, leaving space after both-hand hits.
    {
      bars: 8, lead: 'O...B.P.O...P.B.' + 'B.P.BP..O...O...',
      kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...', block: '......x.......x.',
      bass: '0.0.4...5.5.2...' + '3.3.0...4.4.6...',
      melody: '7---9-8-7-4-5---' + '8---7-5-6---7---',
    },
    // Whisk the icing; the final quarter is a deliberate breath.
    { bars: 2, lead: 'R===========....', kick: 'x...x...x...x...', hat: 'xxxxxxxxxxxx....', bass: '3...4...5...6...', melody: '3.4.5.6.7---9---' },
    // Verse reprise: more hand-to-hand passing, with a new melodic answer.
    {
      bars: 8, lead: 'P.B.P...B.P.O...' + 'B.P.BP..P.B.O...',
      kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...',
      bass: '5...2...3...0...' + '1...5...4...6...',
      melody: '5-8-7-5-3---2---' + '6-8-9-7-4---6---',
    },
    // Final chorus: three four-bar arcs, high answers then a knead/whisk turnaround.
    {
      bars: 12,
      lead: 'O...B.P.O...P.B.' + 'B.P.BP..O...O...' + 'K===========....' + 'R=======..O...O.',
      kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...', block: '......x.......x.',
      bass: '0.0.4...5.5.2...' + '3.3.0...4.4.6...' + '5---2---3---4---' + '3---4---0-------',
      melody: '7---9-8-7-4-5---' + '8---9-7-8---9---' + '5---8---7---6---' + '8-7-6-8-9---7---',
    },
    // Biggest ending: rising roll, three broad flips, final double-octave tonic.
    {
      bars: 3, lead: 'R===========....' + 'O...O...O.......' + 'O...............',
      kick: 'x...x...x...x...' + 'x...x...x.......' + 'x...............',
      hat: 'xxxxxxxxxxxx....' + '..x...x...x.....' + 'x...............',
      clap: '....x.......x...' + 'x...x...x.......' + 'x...............',
      bass: '3...4...5...6...' + '4---6---4-------' + '0---------------',
      melody: '5-6-7-8-9-------' + '8---9---6-------' + '7---------------',
    },
    { bars: 1, bass: '0---------------', melody: '0---------------' },
  ],
  // Snack keeps the audible last offbeat flip of the chorus turnaround as a BOOM.
  overrides: { snack: { 574: 'B' } },
};
