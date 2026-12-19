// Chances of placing (W21): a plain statistic from real times, never a price. For each of the rider's recent runs we
// ask "where would this time have finished against this field?" and report the share that would have placed.
// BET-1: stats only. No money, no odds for money, no bet links, ever. The minimum number of runs is an Admin setting.
export type Chance = { places: number; share: number; runs: number } | null;

export function chanceOfPlacing(myTimes: number[], fieldTimes: number[], places: number, minRuns: number): Chance {
  const mine = myTimes.filter((t) => Number.isFinite(t) && t > 0);
  const field = fieldTimes.filter((t) => Number.isFinite(t) && t > 0).sort((a, b) => a - b);
  if (mine.length < minRuns || places < 1) return null;
  const placed = mine.filter((t) => field.filter((f) => f < t).length < places).length;
  return { places, share: placed / mine.length, runs: mine.length };
}

// The words a member reads: a share of past runs, never "odds".
export function chanceWords(c: Chance): string {
  if (!c) return "Not enough runs yet to say.";
  const pct = Math.round(c.share * 100);
  return `${pct} in 100 of your last ${c.runs} runs would have placed in the top ${c.places} of this field.`;
}
