import type { CameFrom } from "./came-from";

export type VisitRow = { day: string; came_from: CameFrom; visits: number };
export type DayVisits = { day: string; total: number; from: Partial<Record<CameFrom, number>> };

/** One line per day, newest first, from the counts kept by day and way in. */
export function byDay(rows: VisitRow[]): DayVisits[] {
  const days = new Map<string, DayVisits>();
  for (const r of rows) {
    const d = days.get(r.day) ?? { day: r.day, total: 0, from: {} };
    d.total += r.visits;
    d.from[r.came_from] = (d.from[r.came_from] ?? 0) + r.visits;
    days.set(r.day, d);
  }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
}
export const totalFrom = (rows: VisitRow[], from: CameFrom): number => rows.reduce((n, r) => n + (r.came_from === from ? r.visits : 0), 0);
