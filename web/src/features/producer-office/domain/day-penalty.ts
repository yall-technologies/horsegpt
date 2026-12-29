// Penalty seconds added to a time. No imports: tests load it.
const PER_SECOND = 1000;

/** The time with `taps` penalties of `each` seconds, to thousandths. */
export function withPenalty(seconds: number, taps: number, each: number): number {
  return Math.round((seconds + Math.max(0, taps) * each) * PER_SECOND) / PER_SECOND;
}
