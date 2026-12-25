// Splits whole cents so the parts always add up to the total. Worked in whole numbers: 66.6% of $16,230.00 is
// $10,809.18, while plain computer fractions say $10,809.17.

const PERCENT_WHOLE = 100;
const STEPS = 1_000_000; // a percent or share keeps six decimals

const steps = (n: number) => BigInt(Math.round(n * STEPS));
const sum = (parts: readonly number[]) => parts.reduce((a, b) => a + b, 0);

/** That percent of the total, any part of a cent dropped. The database's class_finalize pays places the same way. */
export function percentOf(totalCents: number, percent: number): number {
  return Number((BigInt(totalCents) * steps(percent)) / steps(PERCENT_WHOLE));
}

/** Each part by percent, and the cents that round off go to the first part (1D). */
export function splitFirstTakesRest(totalCents: number, percents: readonly number[]): number[] {
  const out = percents.map((p) => percentOf(totalCents, p));
  if (out.length) out[0] = (out[0] ?? 0) + totalCents - sum(out);
  return out;
}

/** Each part by its share of all shares, and the cents that round off go one each to the parts that lost the most. */
export function splitByShares(totalCents: number, shares: readonly number[]): number[] {
  const weights = shares.map(steps);
  const all = weights.reduce((a, b) => a + b, BigInt(0));
  if (all <= BigInt(0)) return shares.map(() => 0);
  const parts = weights.map((w, i) => ({ i, cents: Number((BigInt(totalCents) * w) / all), lost: (BigInt(totalCents) * w) % all }));
  const left = totalCents - sum(parts.map((p) => p.cents));
  const lucky = new Set([...parts].sort((a, b) => (a.lost === b.lost ? a.i - b.i : a.lost > b.lost ? -1 : 1)).slice(0, left).map((p) => p.i));
  return parts.map((p) => p.cents + (lucky.has(p.i) ? 1 : 0));
}
