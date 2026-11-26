/**
 * The perspective highway: a Guitar Hero-style strip that runs from far up the screen down to the hit line near the
 * bottom. Pure math, no DOM. Notes move at a constant speed in depth, so they speed up and grow as they approach, and
 * a note whose time is the visual song time sits exactly on the hit line (what calibration's picture offset lines up).
 */
export const HIGHWAY = {
  /** Screen centre of the highway. */
  cx: 525,
  /** The hit line, where a note is when its time is heard. */
  hitY: 1110,
  /** The vanishing point (off the top of the screen, so the far end is not a pin-prick). */
  vpY: -420,
  /** The far end of the highway on screen. */
  farY: 170,
  /** Full highway width at the hit line; each drum lane is half of it. */
  width: 900,
  /** Seconds of song shown between the far end and the hit line, the same for every tempo. */
  look: 1.9,
} as const;

/** Lane centres at the hit line, in screen pixels from the centre. */
export const LANE_X = { left: -HIGHWAY.width / 4, right: HIGHWAY.width / 4 } as const;

const FAR_SCALE = (HIGHWAY.farY - HIGHWAY.vpY) / (HIGHWAY.hitY - HIGHWAY.vpY);
/** Depth of the far end, in units of the camera distance to the hit line. */
const DEPTH = 1 / FAR_SCALE - 1;

/** Scale at `dt` seconds before the note is heard (negative once it has passed): 1 on the hit line. */
export function scaleAt(dt: number) {
  return 1 / (1 + DEPTH * Math.max(-0.3, dt) / HIGHWAY.look);
}

/** Screen y of a scale. */
export function yOf(s: number) { return HIGHWAY.vpY + (HIGHWAY.hitY - HIGHWAY.vpY) * s; }

/** Where a point `x` pixels from the centre (measured at the hit line) is drawn, `dt` seconds before it is heard. */
export function project(dt: number, x = 0) {
  const s = scaleAt(dt);
  return { x: HIGHWAY.cx + x * s, y: yOf(s), s };
}

export const FAR = FAR_SCALE;
/** The highway's near edge sits a little past the hit line. */
export const NEAR = (HIGHWAY.hitY + 80 - HIGHWAY.vpY) / (HIGHWAY.hitY - HIGHWAY.vpY);
/** Time before the hit at which something is at scale s (inverse of scaleAt). */
export function dtAt(s: number) { return (1 / s - 1) * HIGHWAY.look / DEPTH; }
