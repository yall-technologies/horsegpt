// Fantasy stable: pick up to PICKS horse-and-rider runs before an event, within a BUDGET of points.
// Points come from official results. Just for fun: no money, no prizes.
// The database (horsegpt.fantasy_cost / fantasy_save) applies the same cost rule and limits; keep them in step.

export const PICKS = 5;
export const BUDGET = 100;

/** Cost of a pick from recent form: 10, plus 5 for each top-3 finish in the year before the event, at most 40. */
export function costFromForm(top3: number): number {
  const n = Math.min(Math.max(Math.floor(Number.isFinite(top3) ? top3 : 0), 0), 6);
  return 10 + 5 * n;
}

/** Points for one official result: 1st 10, 2nd 8, 3rd 6, 4th 5, 5th 4, 6th 3, 7th 2, 8th 1; a clean run outside the top 8 gets 1;
 *  no time, disqualified, scratched and the like get 0. */
export function pointsForResult(place: number | null, noTimeCode: string | null = null): number {
  if (noTimeCode) return 0;
  if (place == null || !Number.isFinite(place) || place < 1) return 0;
  const table = [10, 8, 6, 5, 4, 3, 2, 1];
  return place <= table.length ? table[place - 1] : 1;
}

export type ResultRow = { entryId: string; goRound: number; place: number | null; noTimeCode: string | null };

/** Points per entry, adding every go-round. */
export function pointsByEntry(results: ResultRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of results) out.set(r.entryId, (out.get(r.entryId) ?? 0) + pointsForResult(r.place, r.noTimeCode));
  return out;
}

export type PickCheck = { ok: true; cost: number } | { ok: false; cost: number; error: string };

/** Checks a set of picks against the rules (same rules the database checks). */
export function checkPicks(picks: string[], costs: Map<string, number>): PickCheck {
  const unique = new Set(picks);
  const cost = [...unique].reduce((s, id) => s + (costs.get(id) ?? 0), 0);
  if (unique.size !== picks.length) return { ok: false, cost, error: "Each run can only be picked once." };
  if (picks.length === 0) return { ok: false, cost, error: "Pick at least one run." };
  if (picks.length > PICKS) return { ok: false, cost, error: `Pick up to ${PICKS}.` };
  if (picks.some((p) => !costs.has(p))) return { ok: false, cost, error: "One of your picks isn't in this event any more." };
  if (cost > BUDGET) return { ok: false, cost, error: `That's ${cost} points. Your budget is ${BUDGET}.` };
  return { ok: true, cost };
}

export type Team = { userId: string; name: string; picks: string[]; mine: boolean };
export type Standing = Team & { points: number; rank: number };

/** Leaderboard: most points first; ties share a rank (1, 2, 2, 4); same points sort by name. */
export function leaderboard(teams: Team[], points: Map<string, number>): Standing[] {
  const scored = teams.map((t) => ({ ...t, points: t.picks.reduce((s, p) => s + (points.get(p) ?? 0), 0) }));
  scored.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  let rank = 0;
  return scored.map((t, i) => {
    if (i === 0 || t.points !== scored[i - 1].points) rank = i + 1;
    return { ...t, rank };
  });
}

/** "1st", "2nd", "3rd", "4th", "11th", "22nd". */
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}
