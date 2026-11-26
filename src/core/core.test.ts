import { describe, expect, it } from 'vitest';
import { generateChart, songSeconds, stepSeconds, type Note } from './chart';
import { LATE, Play, WINDOWS } from './play';
import { SongClock, beatError, parseOffsets, tapStats } from './clock';
import { pancakes } from '../songs/pancakes';
import { Session } from './session';

const tap = (time: number, side: 'left' | 'right' = 'left'): Note => ({ kind: 'tap', side, time, step: 0 });

describe('judgement windows', () => {
  it('grades by distance from the note: ±45 ms great, ±90 ms good, ±135 ms miss, beyond that ignored', () => {
    const cases: [number, string | null][] = [[0, 'great'], [0.044, 'great'], [-0.044, 'great'], [0.05, 'good'], [-0.089, 'good'],
      [0.1, 'miss'], [-0.134, 'miss'], [0.14, null], [-0.2, null]];
    for (const [delta, expected] of cases) {
      const play = new Play([tap(1)]);
      const hit = play.press('left', 1 + delta);
      expect(hit && hit.type === 'judged' ? hit.grade : null, `delta ${delta}`).toBe(expected);
    }
  });

  it('the wrong drum is a miss, and an unpressed note is missed once its window passes', () => {
    const play = new Play([tap(1, 'left'), tap(2, 'right')]);
    expect(play.press('right', 1)).toMatchObject({ grade: 'miss', note: 0 });
    expect(play.tick(2 + WINDOWS.bad + LATE + 0.001)).toEqual([1]);
    expect(play.counts).toEqual({ great: 0, good: 0, miss: 2 });
    expect(play.finished).toBe(true);
  });

  it('a BIG note takes both drums; the second within 50 ms completes it', () => {
    const play = new Play([{ kind: 'big', time: 1, step: 0 }]);
    expect(play.press('left', 1)).toMatchObject({ type: 'half' });
    expect(play.score).toBe(0);
    expect(play.press('right', 1.03)).toMatchObject({ type: 'chord', grade: 'great' });
    expect(Math.round(play.score)).toBe(1_000_000);
    expect(play.rank).toBe('FULL COMBO');
  });

  it('a BIG played with one drum is a miss, and a GOOD chord pays half', () => {
    const one = new Play([{ kind: 'big', time: 1, step: 0 }]);
    one.press('left', 1);
    one.tick(1 + WINDOWS.bad + LATE + 0.01);
    expect(one.counts).toEqual({ great: 0, good: 0, miss: 1 });
    expect(one.score).toBe(0);
    expect(one.rank).not.toBe('FULL COMBO');
    const good = new Play([{ kind: 'big', time: 1, step: 0 }]);
    good.press('left', 1.06);
    expect(good.press('right', 1.07)).toMatchObject({ type: 'chord', grade: 'good' });
    expect(Math.round(good.score)).toBe(500_000);
  });

  it('a frame drawn after a press never invalidates it: settling waits for late events', () => {
    const play = new Play([tap(1), { kind: 'big', time: 2, step: 0 }]);
    expect(play.tick(1.15)).toEqual([]);
    expect(play.press('left', 1.0)).toMatchObject({ grade: 'great' });
    play.press('left', 2.0);
    play.tick(2.06);
    expect(play.press('right', 2.03)).toMatchObject({ type: 'chord', grade: 'great' });
    expect(play.counts.miss).toBe(0);
  });

  it('an earlier miss settles before a later hit, so it never resets the new combo', () => {
    const play = new Play([tap(1), tap(1.25)]);
    expect(play.press('left', 1.23)).toMatchObject({ grade: 'great', note: 1 });
    expect(play.counts.miss).toBe(1);
    expect(play.combo).toBe(1);
    play.tick(1.5);
    expect(play.combo).toBe(1);
  });

  it('a BIG right at the end of a roll is not swallowed by the roll, and the roll end is exclusive', () => {
    const notes: Note[] = [{ kind: 'roll', time: 46, end: 47, step: 0 }, { kind: 'big', time: 47, step: 0 }];
    const play = new Play(notes);
    expect(play.press('left', 46.5)).toMatchObject({ type: 'roll' });
    expect(play.press('left', 46.98)).toMatchObject({ type: 'half', note: 1 });
    expect(play.press('right', 46.99)).toMatchObject({ type: 'chord', grade: 'great' });
    // A last roll mash that lands inside the BIG's window does not use it up: the real chord still counts.
    const stray = new Play(notes);
    stray.press('left', 46.92);
    stray.press('right', 47);
    expect(stray.press('left', 47.01)).toMatchObject({ type: 'chord', grade: 'great' });
    expect(stray.counts.miss).toBe(0);
    const good = new Play(notes);
    expect(good.press('left', 46.92)).toMatchObject({ type: 'half', note: 1 });
    expect(good.press('right', 46.93)).toMatchObject({ type: 'chord', grade: 'good' });
    const edge = new Play([{ kind: 'roll', time: 1, end: 2, step: 0 }, tap(2)]);
    expect(edge.press('left', 2)).toMatchObject({ type: 'judged', grade: 'great', note: 1 });
  });

  it('a full GREAT combo is worth 1,000,000 before the combo bonus, on the real chart', () => {
    const notes = generateChart(pancakes, 'lunch');
    const play = new Play(notes);
    for (const n of notes) {
      if (n.kind === 'tap') play.press(n.side, n.time);
      if (n.kind === 'big') { play.press('left', n.time); play.press('right', n.time + 0.01); }
      if (n.kind === 'roll') for (let t = n.time; t < n.end; t += 0.06) play.press('left', t);
    }
    play.tick(1e9);
    expect(play.counts.miss).toBe(0);
    expect(play.rank).toBe('FULL COMBO');
    expect(play.score).toBeGreaterThanOrEqual(1_000_000);
    expect(play.score).toBeLessThanOrEqual(1_100_000);
    expect(play.cleared).toBe(true);
  });

  it('drumroll hits score while the roll runs and never break the combo', () => {
    const play = new Play([{ kind: 'roll', time: 1, end: 2, step: 0 }]);
    for (let t = 1; t < 2; t += 0.07) expect(play.press(t > 1.5 ? 'right' : 'left', t)).toMatchObject({ type: 'roll' });
    expect(play.rollHits).toBe(15);
    expect(play.counts.miss).toBe(0);
  });
});

describe('song clock', () => {
  it('judges a press by its event timestamp, not by the frame that handles it', () => {
    const clock = new SongClock(10, 0.02);
    const anchor = { contextTime: 12, performanceTime: 5000 };
    // A key pressed at performance 5100 ms but handled two frames later still means song time 2.1 - 0.02.
    expect(clock.pressAt(anchor, 5100)).toBeCloseTo(2.08);
    const later = { contextTime: 12.1333, performanceTime: 5133.3 };
    expect(clock.pressAt(later, 5100)).toBeCloseTo(2.08, 3);
    const play = new Play([tap(2.08)]);
    expect(play.press('left', clock.pressAt(later, 5100))).toMatchObject({ grade: 'great' });
  });

  it('calibration statistics: median offset and spread of taps against a metronome', () => {
    const period = 0.5;
    const taps = [0.53, 1.04, 1.52, 2.03, 2.55, 3.03];
    const stats = tapStats(taps.map(t => beatError(t, period)));
    expect(stats.median).toBeCloseTo(0.03);
    expect(stats.sigma).toBeLessThan(0.01);
    expect(parseOffsets('{"input":0.04,"visual":-0.01}')).toEqual({ input: 0.04, visual: -0.01 });
    expect(parseOffsets('{"input":9}')).toEqual({ input: 0, visual: 0 });
    expect(parseOffsets('nope')).toEqual({ input: 0, visual: 0 });
  });
});

describe('charts come from the song', () => {
  it('every chart note sits on a 16th step of the song and inside it', () => {
    for (const tier of ['snack', 'lunch', 'feast'] as const) {
      const notes = generateChart(pancakes, tier);
      expect(notes.length).toBeGreaterThan(20);
      for (const n of notes) {
        expect(n.time / stepSeconds(pancakes)).toBeCloseTo(n.step);
        expect(n.time).toBeLessThan(songSeconds(pancakes));
      }
    }
  });

  it('tiers get denser and Snack has no BIG notes', () => {
    const count = (t: 'snack' | 'lunch' | 'feast') => generateChart(pancakes, t).length;
    expect(count('snack')).toBeLessThan(count('lunch'));
    expect(count('lunch')).toBeLessThan(count('feast'));
    expect(generateChart(pancakes, 'snack').some(n => n.kind === 'big')).toBe(false);
    expect(generateChart(pancakes, 'feast').filter(n => n.kind === 'roll').length).toBe(2);
  });
});

describe('retry starts fresh', () => {
  it('a retry mid-song resets score, combo, gauge, cursor and the song clock', () => {
    const session = new Session(pancakes, 'lunch');
    session.begin(100, 0);
    const notes = session.play.notes;
    for (const n of notes.slice(0, 12)) if (n.kind === 'tap') session.press(n.side, n.time);
    session.play.tick(notes[12]!.time);
    expect(session.play.score).toBeGreaterThan(0);
    expect(session.play.combo).toBeGreaterThan(0);
    expect(session.play.cursor).toBeGreaterThan(0);
    const before = session.play;

    session.retry(250, 0);
    expect(session.play).not.toBe(before);
    expect(session.play.score).toBe(0);
    expect(session.play.combo).toBe(0);
    expect(session.play.maxCombo).toBe(0);
    expect(session.play.gauge).toBe(0);
    expect(session.play.cursor).toBe(0);
    expect(session.play.results.every(r => r === null)).toBe(true);
    expect(session.clock.start).toBe(250);
    expect(session.clock.heardAt({ contextTime: 250, performanceTime: 0 }, 0)).toBe(0);
    expect(session.attempt).toBe(2);
  });
});
