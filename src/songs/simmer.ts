import type { Song } from '../core/chart';

/** E in-sen: E F A B D, two octaves. Original, unhurried lantern-lit melody. */
const SCALE = [0, 1, 5, 7, 10, 12, 13, 17, 19, 22].map(s => 329.63 * 2 ** (s / 12));

export const simmer: Song = {
  id: 'simmer',
  title: 'Midnight Miso Simmer',
  dish: 'miso soup',
  bpm: 84,
  scale: SCALE,
  sections: [
    // Two-bar spoon count-in; no playable lead.
    { bars: 2, block: 'x...x...x...x...', hat: '......x.......x.' },
    // Intro: steam rises, then the two drums answer one another.
    {
      bars: 2, lead: 'B.......P.......' + 'B.....P.B.......',
      kick: 'x...............', hat: '......x.......x.',
      bass: '0-------3-------', melody: '5-----3-2-------' + '3---4---1-------',
    },
    // Verse: long simmers separated by a breath before the next chop.
    {
      bars: 4, lead: 'S~~~~~..P...B...' + 's~~~~~..B.P.B...',
      kick: 'x.......x.......', hat: '......x.......x.', block: '............x...',
      bass: '0-------3-------' + '4-------2-------',
      melody: '5-----3-2---1---' + '3---4---6---5---',
    },
    // Small spoon fill, not a frantic break in the ballad.
    { bars: 1, lead: 'B.P.BP..P...B...', block: 'x.x.xx..x...x...', bass: '1-------3-------', melody: '1-2-3---4---3---' },
    // Chorus: a wider melody and alternating simmer hands.
    {
      bars: 4, lead: 'S~~~~~~~..P.B.P.' + 's~~~~~~~..B.PB..',
      kick: 'x.......x.......', hat: '..x...x...x...x.', clap: '............x...',
      bass: '2-------4-------' + '3-------0-------',
      melody: '7-----8-7---5---' + '6---5---3---5---',
    },
    // Knead the miso into the broth; full-bar mashes have a recovery beat.
    { bars: 2, lead: 'K===========....', kick: 'x.......x.......', block: '....x.......x...', bass: '1-------0-------', melody: '2-------1-------' + '3-------5-------' },
    // Return: an intimate call and response, eighths and a tiny grace-note pair.
    {
      bars: 4, lead: 'B...P.B.B..P....' + 's~~~~~..B.P.B...',
      kick: 'x.......x.......', hat: '......x.......x.',
      bass: '0-------4-------' + '2-------3-------',
      melody: '5---6-5-3-------' + '2-----1-3---5---',
    },
    // Finale: ladle, taste, and let the final simmer settle.
    {
      bars: 3, lead: 'B.P.BP..S~~~~~..' + 'P...B...s~~~~~..' + 'S~~~~~~~~~~~....',
      kick: 'x.......x.......', hat: '......x.......x.', block: '............x...',
      bass: '2-------3-------' + '1-------3-------' + '0---------------',
      melody: '7---6---5-------' + '3---4---1-------' + '5---------------',
    },
    { bars: 2, bass: '0-------------------------------', melody: '5-------------------------------' },
  ],
  // Keep the verse's audible offbeat PIK in Snack instead of a dull empty beat.
  overrides: { snack: { 92: '.', 90: 'P' } },
};
