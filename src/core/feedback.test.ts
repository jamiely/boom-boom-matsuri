import { describe, expect, it } from 'vitest';
import { RESULTS, burntLine, orderTicket, timingHint } from './feedback';
import { Play, WINDOWS } from './play';

describe('early / late hint', () => {
  it('a GOOD says which way it was off, so the player knows how to fix it', () => {
    const early = new Play([{ kind: 'tap', side: 'left', time: 1, step: 0 }]).press('left', 1 - 0.07)!;
    const late = new Play([{ kind: 'tap', side: 'left', time: 1, step: 0 }]).press('left', 1 + 0.07)!;
    expect(early).toMatchObject({ type: 'judged', grade: 'good' });
    expect(timingHint(early)).toBe('EARLY');
    expect(timingHint(late)).toBe('LATE');
  });

  it('a GREAT, a miss and the other hit types say nothing', () => {
    expect(timingHint({ type: 'judged', note: 0, grade: 'great', delta: WINDOWS.great, side: 'left' })).toBeNull();
    expect(timingHint({ type: 'judged', note: 0, grade: 'miss', delta: 0.12, side: 'left' })).toBeNull();
    expect(timingHint({ type: 'roll', note: 0, side: 'left' })).toBeNull();
    expect(timingHint(null)).toBeNull();
  });
});

describe('order ticket on the results', () => {
  it('a burnt order shows how far the ticket got toward the clear line, never 100%', () => {
    expect(orderTicket(0.66)).toEqual({ percent: 94, soClose: true });
    expect(orderTicket(0.6999)).toEqual({ percent: 99, soClose: true });
    expect(orderTicket(0.35)).toEqual({ percent: 50, soClose: false });
    expect(orderTicket(0)).toEqual({ percent: 0, soClose: false });
  });

  it('a near miss cheers the player on; a far one still tells them the number', () => {
    expect(burntLine(0.66)).toBe('SO CLOSE! ORDER 94% READY');
    expect(burntLine(0.35)).toBe('ORDER 50% READY · もういっかい!');
  });
});

describe('results card layout', () => {
  // Labels are drawn middle-aligned, so each row spans about half its size above and below its y.
  const rows = (tally: number) => [
    { name: 'subtitle', y: RESULTS.subtitle, size: 44 },
    ...Array.from({ length: tally }, (_, i) => ({ name: `tally ${i}`, y: RESULTS.tally + i * RESULTS.tallyStep, size: RESULTS.tallySize })),
    { name: 'score', y: RESULTS.score, size: RESULTS.scoreSize },
    { name: 'best', y: RESULTS.best, size: RESULTS.newBestSize * 1.06 },
    { name: 'rank', y: RESULTS.rank, size: RESULTS.rankSize },
    { name: 'prompt', y: RESULTS.prompt, size: 38 },
  ];

  it('no row overlaps the next, even with LOAVES and a pulsing NEW BEST', () => {
    for (const tally of [5, 6]) {
      const r = rows(tally);
      for (let i = 1; i < r.length; i++) {
        const a = r[i - 1]!, b = r[i]!;
        expect(a.y + a.size / 2, `${a.name} runs into ${b.name}`).toBeLessThanOrEqual(b.y - b.size / 2);
      }
    }
  });
});
