// This week against last week, and one year looked back on. Only what the rides say.
import { mondayOf, ymdAdd, type Units } from "./ride-words.ts";
import { DAYS_PER_WEEK } from "./measures.ts";
import { isRide, records, type RideRecord, type RideRow } from "./records.ts";

const YEAR_CHARS = 4;
const MONTH_CHARS = 7;

export type Totals = { rides: number; minutes: number; distanceM: number; climbM: number };
export type HorseShare = { animalId: string | null; rides: number; minutes: number; pct: number };
export type YearReview = Totals & {
  horses: HorseShare[]; shareBy: "time" | "rides"; bestMonth: (Totals & { month: string }) | null;
  longest: RideRecord | null; recordsSet: RideRecord[];
};

export function totals(rides: RideRow[]): Totals {
  const sum = (f: (r: RideRow) => number | null) => rides.reduce((s, r) => s + Number(f(r) ?? 0), 0);
  return { rides: rides.length, minutes: sum((r) => r.minutes), distanceM: sum((r) => r.distance_m), climbM: sum((r) => r.climb_m) };
}

export function weekCompare(logs: RideRow[], today: string): { now: Totals; before: Totals } {
  const start = mondayOf(today), prior = ymdAdd(start, -DAYS_PER_WEEK);
  const rides = logs.filter(isRide);
  return {
    now: totals(rides.filter((r) => r.on_date >= start && r.on_date <= today)),
    before: totals(rides.filter((r) => r.on_date >= prior && r.on_date < start)),
  };
}

/** Years that can be picked, newest first: from the first ride to this year. */
export function yearsOf(logs: RideRow[], today: string): number[] {
  const now = Number(today.slice(0, YEAR_CHARS));
  const first = logs.filter(isRide).reduce((y, r) => Math.min(y, Number(r.on_date.slice(0, YEAR_CHARS))), now);
  return Array.from({ length: now - first + 1 }, (_, i) => now - i);
}

export function yearReview(logs: RideRow[], year: number, units: Units, maxMph: number): YearReview {
  const inYear = (day: string) => Number(day.slice(0, YEAR_CHARS)) === year;
  const rides = logs.filter((r) => isRide(r) && inYear(r.on_date));
  const all = totals(rides);
  const by = (key: (r: RideRow) => string) => {
    const m = new Map<string, RideRow[]>();
    for (const r of rides) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return [...m];
  };
  const shareBy = all.minutes > 0 ? "time" : "rides";
  const horses = by((r) => r.animal_id ?? "").map(([id, rs]) => {
    const t = totals(rs);
    const pct = Math.round((shareBy === "time" ? t.minutes / all.minutes : t.rides / all.rides) * 100);
    return { animalId: id || null, rides: t.rides, minutes: t.minutes, pct };
  }).sort((a, b) => b.pct - a.pct || b.rides - a.rides);
  const months = by((r) => r.on_date.slice(0, MONTH_CHARS)).map(([month, rs]) => ({ month, ...totals(rs) }))
    .sort((a, b) => b.minutes - a.minutes || b.rides - a.rides || a.month.localeCompare(b.month));
  // A record was set this year when the best ride up to the end of the year is one of this year's.
  const upTo = logs.filter((r) => Number(r.on_date.slice(0, YEAR_CHARS)) <= year);
  return {
    ...all, horses, shareBy, bestMonth: months[0] ?? null,
    longest: records(rides, units, maxMph).find((r) => r.key === "longest") ?? null,
    recordsSet: records(upTo, units, maxMph).filter((r) => inYear(r.on)),
  };
}
