// Money math for the payout screens. No imports: the unit test loads this file as it is.
const SCALE = 10_000; // place percents carry at most four decimals
const TWO = BigInt(2);

/** Cents for each place, rounded the way the database does it: on the running total, so no cent is lost. */
export function placeDollars(purseCents: number, pcts: number[]): number[] {
  const purse = BigInt(Math.round(purseCents));
  const whole = BigInt(100 * SCALE);
  const upTo = (units: number) => Number((purse * BigInt(units) * TWO + whole) / (whole * TWO));
  let run = 0;
  return pcts.map((p) => {
    const before = run;
    run += Math.round(p * SCALE);
    return upTo(run) - upTo(before);
  });
}

/** The office charge as a percent of the entry fee; null when there is no fee. */
export function officePct(feeCents: number, officeCents: number): number | null {
  return feeCents > 0 ? (100 * Math.min(officeCents, feeCents)) / feeCents : null;
}

/** What is left for the rider after everyone else's percent. */
export function riderRest(pcts: number[]): number {
  return Math.max(0, Math.round((100 - pcts.reduce((a, b) => a + b, 0)) * 100) / 100);
}
