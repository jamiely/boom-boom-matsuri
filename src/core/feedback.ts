/** Player-facing feedback that is worth getting exactly right: pure, so it is tested without a screen. */
import { CLEAR_LINE, type Hit } from './play';

/** Which way a GOOD was off, so a player who keeps getting GOODs knows whether to wait or hurry. */
export function timingHint(hit: Hit | null): 'EARLY' | 'LATE' | null {
  if (!hit || hit.type !== 'judged' || hit.grade !== 'good') return null;
  return hit.delta < 0 ? 'EARLY' : 'LATE';
}

/** A ticket this far toward the clear line is a near miss worth cheering on. */
export const SO_CLOSE = 0.85;

/** How far a burnt order's ticket got toward the clear line, in whole percent (never 100: it didn't clear). */
export function orderTicket(gauge: number) {
  const share = Math.max(0, Math.min(1, gauge / CLEAR_LINE));
  return { percent: Math.min(99, Math.floor(share * 100)), soClose: share >= SO_CLOSE };
}

/** The line under A BIT BURNT!: how close the order came, so the retry has a target. */
export function burntLine(gauge: number) {
  const { percent, soClose } = orderTicket(gauge);
  return soClose ? `SO CLOSE! ORDER ${percent}% READY` : `ORDER ${percent}% READY · もういっかい!`;
}

/** Results card rows (y of each label's middle, and sizes), spaced so nothing overlaps even with six tally lines. */
export const RESULTS = {
  subtitle: 470, tally: 590, tallyStep: 70, tallySize: 52, score: 1030, scoreSize: 110,
  best: 1125, newBestSize: 60, rank: 1250, rankSize: 150, prompt: 1390,
} as const;
