// The best time in each town. Arenas and patterns differ, so a time only means something beside others from the same place.
import { bestResults, type BestRules } from "../../../../lib/best-results.ts";
import { townOf } from "./facts.ts";
import { isTotal, type RecordLine } from "./lines.ts";

export type TownBest = { town: string; sport: string; time: number; results: number };

/** The towns with the most results first. */
export function townBests(lines: RecordLine[], rules: BestRules, most: number): TownBest[] {
  const single = lines.filter((l) => !isTotal(l) && townOf(l));
  return [...Map.groupBy(single, (l) => townOf(l)!)].flatMap(([town, all]) => {
    const best = bestResults(all, rules).bests.find((b) => b.win === "fastest");
    return best ? [{ town, sport: best.sport, time: best.value, results: all.length }] : [];
  }).sort((a, b) => b.results - a.results || a.town.localeCompare(b.town)).slice(0, most);
}
