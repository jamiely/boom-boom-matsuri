import type { Song } from '../core/chart';

/** D major pentatonic over two octaves: D E F# A B. */
const D = 293.66;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21].map(s => D * 2 ** (s / 12));

/** Song 1: a bouncy 120 BPM opener. Original melody. */
export const pancakes: Song = {
  id: 'pancakes',
  title: 'Flip Flop Pancakes',
  dish: 'fluffy pancakes',
  bpm: 120,
  scale: SCALE,
  sections: [
    // Count-in: wood blocks only, no notes, so the player catches the beat.
    { bars: 2, block: 'x...x...x...x...', hat: '..x...x...x...x.' },
    // Verse: steady BOOMs on the beat.
    {
      bars: 4,
      lead: 'B...B...B...B...' + 'B...B...P...P...',
      kick: 'x.......x.......', hat: '..x...x...x...x.', clap: '....x.......x...',
      bass: '0...0...3...3...' + '2...2...1...1...',
      melody: '5-6-7-6-5-3-5---' + '7-8-7-6-5---3---',
    },
    // Verse 2: BOOM-PIK chatter on eighths.
    {
      bars: 8,
      lead: 'B.P.B...B.P.P...' + 'B...P.B.P...O...',
      kick: 'x.....x.x.......', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...',
      bass: '0...0.0.3...3.3.' + '2...2.2.1...1.1.',
      melody: '5-6-7-6-5-3-5---' + '7-8-9-8-7---6---',
    },
    // Whisk fill: a drumroll.
    { bars: 1, lead: 'R===========....', kick: 'x...x...x...x.x.', hat: 'xxxxxxxxxxxxxxxx', bass: '0.0.0.0.3.3.4.4.', melody: '5.6.7.8.9-----..' },
    // Chorus: sixteenth flurries and BIG flips.
    {
      bars: 8,
      lead: 'O...B.BPB...P.P.' + 'B.BPB.P.O...O...',
      kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...', block: '......x.......x.',
      bass: '0.0.5.0.3.3.8.3.' + '2.2.7.2.1.1.6.1.',
      melody: '9-8-7-5-6-7-5---' + '7-8-9-7-8---5---',
    },
    // Finale: one more whisk, then the big flip.
    { bars: 1, lead: 'R=======O...O...', kick: 'x...x...x...x...', hat: 'xxxxxxxx........', clap: '........x...x...', bass: '0.0.0.0.0...5...', melody: '5.7.9.7.9---9---' },
    // Tail: let the last chord ring.
    { bars: 1, kick: 'x...............', bass: '0---------------', melody: '5---------------' },
  ],
};
