// The best result on a horse's or rider's page, one for each sport, by what wins in that sport: the fastest time, the highest score
// or the lowest score. Which sports are which is set in Admin (best_fastest_sports, best_highest_sports, best_lowest_sports).
// A sport on no list gets no best, and the page says so.
type Line = { discipline: string | null; place: string | null; time_sec: number | null; score: number | null };
export type Win = "fastest" | "highest" | "lowest";
type Rule = { win: Win; from: number; to: number };
export type BestRules = ReadonlyMap<string, Rule>;
export type Best = { sport: string; win: Win; value: number };

const RANGE = /\s*\(([\d.]+) to ([\d.]+)\)\s*$/;
const key = (sport: string | null) => (sport ?? "").trim().toLowerCase();

/** "Bull riding (1 to 100); Cutting (60 to 80)" -> each sport, with the scores one judged run can have when they are given. */
export function readRules(settings: Record<Win, string>): BestRules {
  const rules = new Map<string, Rule>();
  for (const win of ["fastest", "highest", "lowest"] as const) {
    for (const item of settings[win].split(";")) {
      const range = RANGE.exec(item);
      const sport = key(item.replace(RANGE, ""));
      if (sport) rules.set(sport, { win, from: range ? Number(range[1]) : 0, to: range ? Number(range[2]) : Infinity });
    }
  }
  return rules;
}

/** A place, or no word at all. Words such as Out, No time, Exhibition or Time unclear mark a result that didn't count. */
const counts = (l: Line) => !l.place || /\d/.test(l.place);
const has = (l: Line) => (l.time_sec ?? 0) > 0 || l.score != null;

/** What the line shows for its sport's rule, or null: a total of several rides or judges is outside the range of one. */
function valueOf(l: Line, rule: Rule): number | null {
  const v = rule.win === "fastest" ? l.time_sec : l.score;
  return v != null && v >= rule.from && v <= rule.to && (rule.win !== "fastest" || v > 0) ? v : null;
}

/** The bests, the sport with the most results first, and the sports with results but no rule for what wins. */
export function bestResults(lines: Line[], rules: BestRules): { bests: Best[]; noRule: string[] } {
  const found = new Map<string, Best & { runs: number }>();
  const noRule = new Map<string, string>();
  for (const l of lines.filter((x) => counts(x) && has(x))) {
    const rule = rules.get(key(l.discipline));
    if (!rule) { noRule.set(key(l.discipline), l.discipline?.trim() || "Sport not listed"); continue; }
    const value = valueOf(l, rule);
    if (value == null) continue;
    const best = found.get(key(l.discipline)) ?? { sport: l.discipline!.trim(), win: rule.win, value, runs: 0 };
    const better = rule.win === "highest" ? Math.max(best.value, value) : Math.min(best.value, value);
    found.set(key(l.discipline), { ...best, value: better, runs: best.runs + 1 });
  }
  const bests = [...found.values()].sort((a, b) => b.runs - a.runs).map(({ sport, win, value }) => ({ sport, win, value }));
  return { bests, noRule: [...noRule.values()] };
}
