// The best result on a horse's or rider's page, one for each sport, by what wins in that sport: the fastest time, the highest score
// or the lowest score. Which sports are which, and the sources that can't be compared, are set in Admin (best_fastest_sports,
// best_highest_sports, best_lowest_sports, best_skip_sources). A sport with results but no best is named with the reason.
type Line = { discipline: string | null; place: string | null; time_sec: number | null; score: number | null; source_label?: string | null };
export type Win = "fastest" | "highest" | "lowest";
type Rule = { win: Win; from: number; to: number };
export type BestRules = { sports: ReadonlyMap<string, Rule>; skip: ReadonlySet<string> };
export type Best = { sport: string; win: Win; value: number };
/** Why a sport has results but no best: no rule on a list, no result one run can have, or only sources that can't be compared. */
export type Why = "rule" | "range" | "source";
export type NoBest = { sport: string; why: Why };

const RANGE = /\s*\((?:from ([\d.]+)|([\d.]+) to ([\d.]+))\)\s*$/;
const SURER: Record<Why, number> = { source: 0, range: 1, rule: 2 };
const key = (sport: string | null) => (sport ?? "").trim().toLowerCase();

/** "Bull riding (1 to 100); Team roping (from 2.5)" -> each sport, with what one run can have when that is given. */
export function readRules(settings: Record<Win | "skip", string>): BestRules {
  const sports = new Map<string, Rule>();
  for (const win of ["fastest", "highest", "lowest"] as const) {
    for (const item of settings[win].split(";")) {
      const range = RANGE.exec(item);
      const sport = key(item.replace(RANGE, ""));
      if (sport) sports.set(sport, { win, from: Number(range?.[1] ?? range?.[2] ?? 0), to: Number(range?.[3] ?? Infinity) });
    }
  }
  return { sports, skip: new Set(settings.skip.split(";").map(key).filter(Boolean)) };
}

/** A place, or no word at all. Words such as Out, No time, Exhibition or Time unclear mark a result that didn't count. */
const counts = (l: Line) => !l.place || /\d/.test(l.place);
const has = (l: Line) => (l.time_sec ?? 0) > 0 || l.score != null;

/** What the line shows for its sport's rule, or null: a total of several rides or judges is outside the range of one. */
function valueOf(l: Line, rule: Rule): number | null {
  const v = rule.win === "fastest" ? l.time_sec : l.score;
  return v != null && v >= rule.from && v <= rule.to && (rule.win !== "fastest" || v > 0) ? v : null;
}

/** The bests, the sport with the most results first, and the sports with results but no best, each with the reason. */
export function bestResults(lines: Line[], { sports, skip }: BestRules): { bests: Best[]; noBest: NoBest[] } {
  const found = new Map<string, Best & { runs: number }>();
  const without = new Map<string, NoBest>();
  for (const l of lines.filter((x) => counts(x) && has(x))) {
    const id = key(l.discipline);
    const rule = sports.get(id);
    const value = rule ? valueOf(l, rule) : null;
    const why: Why | null = !rule ? "rule" : skip.has(key(l.source_label ?? null)) ? "source" : value == null ? "range" : null;
    if (!rule || value == null || why) {
      const known = without.get(id);
      if (why && (!known || SURER[why] > SURER[known.why])) without.set(id, { sport: l.discipline?.trim() || "Sport not listed", why });
      continue;
    }
    const best = found.get(id) ?? { sport: l.discipline!.trim(), win: rule.win, value, runs: 0 };
    const better = rule.win === "highest" ? Math.max(best.value, value) : Math.min(best.value, value);
    found.set(id, { ...best, value: better, runs: best.runs + 1 });
  }
  const bests = [...found.values()].sort((a, b) => b.runs - a.runs).map(({ sport, win, value }) => ({ sport, win, value }));
  return { bests, noBest: [...without].filter(([id]) => !found.has(id)).map(([, n]) => n) };
}
