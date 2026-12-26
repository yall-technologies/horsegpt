// More from one show's placings: what it took to win or get a check in each class, and every horse and rider's rounds added up.
import { isTotal, placeNumber } from "./lines.ts";

export type ShowLine = { class_name: string | null; division?: string | null; go_round: string | null; place: string | null; time_sec: number | null; score: number | null; money: number | null; horse: string | null; rider: string | null };
export type ItTook = { group: string; win: number; check: number | null; paid: number };
export type RoundsRow = { horse: string | null; rider: string | null; times: (number | null)[]; total: number | null; clean: number };
export type RoundsTable = { class_name: string; rounds: string[]; rows: RoundsRow[] };

// "2", "2nd Go", "Round 2" and "#2" are all the second round. "Final", "Day 2" and "Average" have no number to add up by.
const ROUND = /^(?:#|round )?(\d+)(?:st|nd|rd|th)?(?: go(?:-round)?)?$/i;
const roundOf = (l: ShowLine) => ROUND.exec(l.go_round?.trim() ?? "")?.[1] ?? null;
const counted = (l: ShowLine) => (placeNumber(l.place) !== null && (l.time_sec ?? 0) > 0 ? l.time_sec : null);

/** The winning time and the slowest time that still got a check. A group without a timed winner is left out. */
export function whatItTook(groups: [string, ShowLine[]][]): ItTook[] {
  return groups.flatMap(([group, lines]) => {
    const won = lines.find((l) => placeNumber(l.place) === 1 && counted(l) !== null);
    if (!won) return [];
    const paid = lines.filter((l) => (l.money ?? 0) > 0 && counted(l) !== null);
    return [{ group, win: won.time_sec!, check: paid.length ? Math.max(...paid.map((l) => l.time_sec!)) : null, paid: paid.length }];
  });
}

/** Only for a class run in two or more numbered go-rounds. A rider missing a round, or with no time in one, has no total and stands below. */
export function roundsOf(lines: ShowLine[]): RoundsTable[] {
  const classes = Map.groupBy(lines.filter((l) => l.class_name && !isTotal(l) && roundOf(l) && (l.rider || l.horse)), (l) => l.class_name!);
  return [...classes].flatMap(([class_name, all]) => {
    const rounds = [...new Set(all.map((l) => roundOf(l)!))].sort((a, b) => Number(a) - Number(b));
    if (rounds.length <= 1 || !all.some((l) => counted(l) !== null)) return [];
    const teams = Map.groupBy(all, (l) => `${l.rider ?? ""}|${l.horse ?? ""}`.toLowerCase());
    const rows = [...teams.values()].map((mine): RoundsRow => {
      const times = rounds.map((r) => mine.filter((l) => roundOf(l) === r).map(counted).find((t) => t !== null) ?? null);
      const clean = times.filter((t) => t !== null);
      return { horse: mine[0]!.horse, rider: mine[0]!.rider, times, clean: clean.length, total: clean.length === rounds.length ? clean.reduce((s, t) => s + t, 0) : null };
    });
    rows.sort((a, b) => b.clean - a.clean || (a.total ?? Infinity) - (b.total ?? Infinity) || 0);
    return [{ class_name, rounds, rows }];
  });
}
