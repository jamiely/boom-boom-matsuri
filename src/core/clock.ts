/**
 * The song clock. Presses are judged by their event timestamps mapped onto the audio clock, never by the frame they
 * are handled in. Pure: the browser adapter feeds it AudioContext.getOutputTimestamp() samples.
 */
export interface Anchor {
  /** AudioContext time (s) of the sample now leaving the speakers. */
  contextTime: number;
  /** performance.now() (ms) at that moment. */
  performanceTime: number;
}

export class SongClock {
  constructor(
    /** AudioContext time at which song time 0 is heard. */
    readonly start: number,
    /** Calibrated input offset in seconds: positive when presses arrive late. */
    readonly inputOffset = 0,
  ) {}

  /** Song time heard at performance time `ms`, according to the latest anchor. */
  heardAt(anchor: Anchor, ms: number) {
    return anchor.contextTime + (ms - anchor.performanceTime) / 1000 - this.start;
  }

  /** Song time a press meant, from its event timestamp. */
  pressAt(anchor: Anchor, eventTimeStamp: number) {
    return this.heardAt(anchor, eventTimeStamp) - this.inputOffset;
  }
}

/** Median and standard deviation of tap errors, for calibration. */
export function tapStats(errors: number[]) {
  if (!errors.length) return { median: 0, sigma: 0 };
  const sorted = [...errors].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
  const sigma = Math.sqrt(errors.reduce((a, b) => a + (b - mean) ** 2, 0) / errors.length);
  return { median, sigma };
}

/** Error of a tap against the nearest beat of a metronome with the given period (both seconds). */
export function beatError(t: number, period: number) {
  return t - Math.round(t / period) * period;
}

export interface Offsets { input: number; visual: number }
export const OFFSETS_KEY = 'bbm-offsets';
export function parseOffsets(raw: string | null): Offsets {
  try {
    const v = JSON.parse(raw ?? '{}');
    const ok = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 0.5;
    return { input: ok(v.input) ? v.input : 0, visual: ok(v.visual) ? v.visual : 0 };
  } catch {
    return { input: 0, visual: 0 };
  }
}
