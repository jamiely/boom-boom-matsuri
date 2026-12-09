import { describe, expect, it } from 'vitest';
import { TIERS, generateChart, songSeconds, stepSeconds, type Note } from './chart';
import { botInputs } from './bot';
import { SONGS } from '../songs';
import { LATE, Play, WINDOWS } from './play';
import { SongClock, beatError, parseOffsets, tapStats } from './clock';
import { pancakes } from '../songs/pancakes';
import { Session } from './session';
import { bestKey, parseBests, recordBest } from './best';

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

describe('simmer, knead and hot pan', () => {
  const hold = (time: number, end: number): Note => ({ kind: 'hold', side: 'left', time, end, step: 0 });

  it('a simmer is graded at its head and counts only when held to the end', () => {
    const held = new Play([hold(1, 2)]);
    expect(held.press('left', 1.01)).toMatchObject({ type: 'simmer', grade: 'great' });
    expect(held.counts.great).toBe(0);
    expect(held.tick(1.5)).toEqual([]);
    held.tick(2.01);
    expect(held.release('left', 2.02)).toBeNull();
    expect(held.counts.great).toBe(1);
    expect(held.simmered).toEqual([0]);
    const early = new Play([hold(1, 2)]);
    early.press('left', 1);
    expect(early.release('left', 1.5)).toMatchObject({ type: 'boiled' });
    expect(early.counts.miss).toBe(1);
    const slack = new Play([hold(1, 2)]);
    slack.press('left', 1);
    expect(slack.release('left', 1.92)).toMatchObject({ type: 'simmered', grade: 'great' });
  });

  it('kneading pops the dough after enough presses of either drum, and is never a miss', () => {
    const play = new Play([{ kind: 'balloon', time: 1, end: 2, need: 3, step: 0 }, tap(3)]);
    expect(play.press('left', 1.1)).toMatchObject({ type: 'knead', count: 1, popped: false });
    play.press('right', 1.2);
    expect(play.press('left', 1.3)).toMatchObject({ type: 'knead', count: 3, popped: true });
    expect(play.press('left', 1.4)).toBeNull();
    play.tick(2.5);
    expect(play.counts.miss).toBe(0);
    expect(play.judgedCount).toBe(1);
  });

  it('touching a hot pan breaks the combo and spoils the full combo; leaving it alone costs nothing', () => {
    const notes: Note[] = [tap(1), { kind: 'hotpan', side: 'right', time: 1.5, step: 0 }, tap(2)];
    const touched = new Play(notes);
    touched.press('left', 1);
    expect(touched.press('right', 1.52)).toMatchObject({ type: 'singed', note: 1 });
    expect(touched.combo).toBe(0);
    touched.press('left', 2);
    expect(touched.counts).toEqual({ great: 2, good: 0, miss: 0 });
    expect(touched.rank).not.toBe('FULL COMBO');
    const clean = new Play(notes);
    clean.press('left', 1); clean.press('left', 2); clean.tick(9);
    expect(clean.rank).toBe('FULL COMBO');
    expect(clean.finished).toBe(true);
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

describe('every chart can be full-combo\'d by the bot', () => {
  for (const song of SONGS) for (const tier of TIERS) {
    it(`${song.id} ${tier}`, () => {
      const notes = generateChart(song, tier);
      const play = new Play(notes);
      for (const input of botInputs(notes)) {
        play.tick(input.time);
        if (input.down) play.press(input.side, input.time); else play.release(input.side, input.time);
      }
      play.tick(1e9);
      expect(play.counts.miss).toBe(0);
      expect(play.singed.size).toBe(0);
      expect(play.rank).toBe('FULL COMBO');
      expect(play.cleared).toBe(true);
      expect([...notes.entries()].filter(([, n]) => n.kind === 'balloon').every(([i]) => play.popped.has(i))).toBe(true);
      // Notes stay readable: no two judged notes closer than a 16th, and nothing hides inside a roll, knead or simmer.
      for (let i = 1; i < notes.length; i++) expect(notes[i]!.time).toBeGreaterThan(notes[i - 1]!.time);
      for (const n of notes) if ('end' in n) expect(notes.some(m => m.time > n.time && m.time < n.end)).toBe(false);
    });
  }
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

describe('personal bests', () => {
  it('a first score is a new best; only a higher score replaces it, per song and tier', () => {
    const bests = parseBests(null);
    expect(recordBest(bests, bestKey('pancakes', 'lunch'), 500_000.4)).toEqual({ previous: 0, isNew: true });
    expect(bests['pancakes/lunch']).toBe(500_000);
    expect(recordBest(bests, bestKey('pancakes', 'lunch'), 400_000)).toEqual({ previous: 500_000, isNew: false });
    expect(recordBest(bests, bestKey('pancakes', 'lunch'), 500_000)).toEqual({ previous: 500_000, isNew: false });
    expect(recordBest(bests, bestKey('pancakes', 'feast'), 100)).toEqual({ previous: 0, isNew: true });
    expect(recordBest(bests, bestKey('pancakes', 'lunch'), 612_345)).toEqual({ previous: 500_000, isNew: true });
    expect(parseBests(JSON.stringify(bests))).toEqual({ 'pancakes/lunch': 612_345, 'pancakes/feast': 100 });
  });

  it('bad stored data is ignored', () => {
    expect(parseBests('not json')).toEqual({});
    expect(parseBests('[1,2]')).toEqual({});
    expect(parseBests(JSON.stringify({ a: 'x', b: -5, c: null, d: 42 }))).toEqual({ d: 42 });
  });
});
