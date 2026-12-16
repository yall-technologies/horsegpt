// Fan judging: members score each run themselves, then compare with the official scores and placings.

export type JudgedRun = {
  entryId: string; label: string; mine: number | null; official: number | null; officialPlace: number | null;
};

/** Parses a typed score ("72.5", "72,5", " 70 "). Returns null for empty or out of range (0 to 1000, two decimals). */
export function parseScore(input: string): number | null {
  const s = String(input ?? "").trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= 1000 ? n : null;
}

/** Places from scores, highest first; equal scores share a place (1, 2, 2, 4). */
export function placesFromScores(scores: { id: string; score: number }[]): Map<string, number> {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  const out = new Map<string, number>();
  let place = 0;
  sorted.forEach((s, i) => {
    if (i === 0 || s.score !== sorted[i - 1].score) place = i + 1;
    out.set(s.id, place);
  });
  return out;
}

export type Comparison = {
  compared: number;            // runs with both my score and an official score
  avgDiff: number | null;      // mean of (mine - official): + means I scored higher than the judges
  avgAbsDiff: number | null;   // mean distance from the official score
  myPlaces: Map<string, number>;
  winnerMatch: boolean | null; // did my top run win officially?
  closeCalls: number;          // runs within 1 point of the official score
  verdict: string;             // one plain sentence
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function compare(runs: JudgedRun[]): Comparison {
  const both = runs.filter((r) => r.mine != null && r.official != null) as (JudgedRun & { mine: number; official: number })[];
  const myPlaces = placesFromScores(runs.filter((r) => r.mine != null).map((r) => ({ id: r.entryId, score: r.mine as number })));
  if (both.length === 0) {
    return { compared: 0, avgDiff: null, avgAbsDiff: null, myPlaces, winnerMatch: null, closeCalls: 0,
      verdict: runs.some((r) => r.official != null) ? "Score some runs to compare with the judges." : "Official scores aren't posted yet." };
  }
  const diffs = both.map((r) => r.mine - r.official);
  const avgDiff = round2(diffs.reduce((s, d) => s + d, 0) / diffs.length);
  const avgAbsDiff = round2(diffs.reduce((s, d) => s + Math.abs(d), 0) / diffs.length);
  const closeCalls = diffs.filter((d) => Math.abs(d) <= 1).length;
  const myTop = [...myPlaces.entries()].filter(([, p]) => p === 1).map(([id]) => id);
  const officialWinners = runs.filter((r) => r.officialPlace === 1).map((r) => r.entryId);
  const winnerMatch = officialWinners.length && myTop.length ? myTop.some((id) => officialWinners.includes(id)) : null;
  const lean = Math.abs(avgDiff) < 0.25 ? "right in line with the judges" : avgDiff > 0 ? "a little more generous than the judges" : "a little tougher than the judges";
  const verdict = `You were ${avgAbsDiff} points from the official score on average, ${lean}.`;
  return { compared: both.length, avgDiff, avgAbsDiff, myPlaces, winnerMatch, closeCalls, verdict };
}
