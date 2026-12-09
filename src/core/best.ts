/** Personal bests per song and tier, kept in Local Storage, so every replay has a score to beat. */
export const BESTS_KEY = 'bbm-bests';

export type Bests = Record<string, number>;

export const bestKey = (song: string, tier: string) => `${song}/${tier}`;

export function parseBests(raw: string | null): Bests {
  try {
    const v: unknown = JSON.parse(raw ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Bests = {};
    for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[k] = Math.round(n);
    return out;
  } catch {
    return {};
  }
}

/**
 * Records a finished score. Returns the best before this play (0 when there was none) and whether this play beat it;
 * a first play with any score counts as a new best.
 */
export function recordBest(bests: Bests, key: string, score: number): { previous: number; isNew: boolean } {
  const previous = bests[key] ?? 0, s = Math.round(score);
  const isNew = s > previous;
  if (isNew) bests[key] = s;
  return { previous, isNew };
}
