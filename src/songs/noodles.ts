import type { Song } from '../core/chart';

/** A dorian: the raised sixth gives this original noodle dance its cheeky lift. */
const SCALE = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15].map(s => 220 * 2 ** (s / 12));

export const noodles: Song = {
  id: 'noodles',
  title: 'Yakisoba Toss-Up',
  dish: 'yakisoba',
  bpm: 150,
  scale: SCALE,
  sections: [
    { bars: 2, block: 'x...x...x...x...', hat: '..x...x...x...x.' },
    // Intro: heat the wok, with short bass/pluck answers.
    {
      bars: 2, lead: 'B...P...B.P.B...', kick: 'x.......x.......', hat: '..x...x...x...x.',
      bass: '0...4...0...6...', melody: '0.2.4...5.4.2...' + '3.5.6...4---2...',
    },
    // Verse: springy offbeat bass against straight alternating chops.
    {
      bars: 8, lead: 'B.P.B.P.B.P.B.P.' + 'B.P.BP..B.P.P...',
      kick: 'x.....x.x.......', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...',
      bass: '..0...0...4...4.' + '..5...5...3...4.',
      melody: '4.2.0...2.4.5...' + '6.5.3...4---2...',
    },
    // Whisk the sauce; leave a beat to recover before the toss.
    { bars: 2, lead: 'R===========....', kick: 'x...x...x...x...', hat: 'xxxxxxxxxxxx....', bass: '0.0.2.2.3.3.4...', melody: '0.2.3.4.5.6.7---' },
    // Chorus: a buoyant run of chops lands on a two-hand toss.
    {
      bars: 8, lead: 'B.P.B.P.B.P.B.P.' + 'B.P.BP..B.P.B.O.',
      kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...', block: '......x.......x.',
      bass: '..0...7...4...4.' + '..5...5...6...4.',
      melody: '7-4.5.7.8-7.5.4.' + '6-5.3.5.4---2---',
    },
    // Pan break: a hot rim replaces a familiar PIK; then whisk and recover.
    { bars: 2, lead: 'B.P.Y...R===....', kick: 'x.......x.......', block: 'x.x.xx..........', bass: '3...5...4-------', melody: '3.5.8...7-------' },
    // Second verse: turn the melody upside down and shift the bass response.
    {
      bars: 8, lead: 'P.B.P.B.P.B.P.B.' + 'B.P.X.P.B.P.BP..',
      kick: 'x.....x.x.......', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...',
      bass: '..3...3...5...5.' + '..0...0...4...6.',
      melody: '8.7.5...6.5.3...' + '4.2.0...2---4...',
    },
    // Chorus return: higher answer after the hot-pan verse.
    {
      bars: 8, lead: 'B.P.B.P.B.P.B.P.' + 'B.P.BP..B.P.B.O.',
      kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...', block: '......x.......x.',
      bass: '..0...7...4...4.' + '..5...5...6...4.',
      melody: '7-4.5.7.8-7.5.4.' + '9-8.7.5.4---7---',
    },
    // Finale: one last sauce whisk, toss and plate.
    {
      bars: 3, lead: 'R===========....' + 'B.P.BP..O...P...' + 'O.......O.......',
      kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...',
      bass: '3...5...6...4...' + '0...4...6...4...' + '0-------0-------',
      melody: '3.5.6.8.7---5---' + '4.5.7.8.9---8---' + '7---------------',
    },
    { bars: 1, kick: 'x...............', bass: '0---------------', melody: '7---------------' },
  ],
  // Lunch turns the penultimate chop of the first chorus phrase into a big toss.
  overrides: { lunch: { 252: 'O' } },
};
