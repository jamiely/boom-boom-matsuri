import { generateChart, type Side, type Song, type Tier } from './chart';
import { SongClock } from './clock';
import { Play } from './play';

/** One song being played; begin and retry build a fresh Play and clock, so nothing carries over. */
export class Session {
  play!: Play;
  clock!: SongClock;
  attempt = 0;
  constructor(readonly song: Song, readonly tier: Tier) {}

  begin(audioStart: number, inputOffset: number) {
    this.play = new Play(generateChart(this.song, this.tier));
    this.clock = new SongClock(audioStart, inputOffset);
    this.attempt++;
  }

  retry(audioStart: number, inputOffset: number) { this.begin(audioStart, inputOffset); }

  press(side: Side, songTime: number) { return this.play.press(side, songTime); }
}
