// The filters and orders of a horse's or rider's list of results. The address carries them, so a view can be shared and Back works.
import { dayOf, gotPaid, isTotal, placeNumber, sportOf, yearOf, type RecordLine } from "./lines.ts";

export const SORTS = { newest: "Newest first", oldest: "Oldest first", money: "Most money first", place: "Best place first", fastest: "Fastest time first" } as const;
export const SHOWS = { all: "Every result", paid: "Only checks", won: "Only wins" } as const;
export type Sort = keyof typeof SORTS;
export type Show = keyof typeof SHOWS;
export type LineView = { sport: string | null; year: string | null; show: Show; sort: Sort };
export type ViewQuery = { sport?: string; year?: string; show?: string; sort?: string };

const isIn = <T extends object>(all: T, v: string | undefined): v is Extract<keyof T, string> => v !== undefined && Object.hasOwn(all, v);

/** What the lines can be filtered by: sports by how often they come up, years newest first. */
export function viewChoices(lines: RecordLine[]): { sports: string[]; years: string[] } {
  const sports = new Map<string, number>();
  for (const l of lines) sports.set(sportOf(l), (sports.get(sportOf(l)) ?? 0) + 1);
  const years = new Set(lines.map(yearOf).filter((y) => y !== null));
  return { sports: [...sports].sort((a, b) => b[1] - a[1]).map(([s]) => s), years: [...years].sort().reverse() };
}

/** Reads the address. A filter that fits nothing here is dropped, and times are only put in order within one sport. */
export function readView(q: ViewQuery, choices: { sports: string[]; years: string[] }): LineView {
  const sport = q.sport && choices.sports.includes(q.sport) ? q.sport : null;
  const oneSport = sport !== null || choices.sports.length === 1;
  const sort = isIn(SORTS, q.sort) ? q.sort : "newest";
  return {
    sport, year: q.year && choices.years.includes(q.year) ? q.year : null, show: isIn(SHOWS, q.show) ? q.show : "all",
    sort: sort === "fastest" && !oneSport ? "newest" : sort,
  };
}

export const isFiltered = (v: LineView) => v.sport !== null || v.year !== null || v.show !== "all";

/** The address of a view: only what differs from the plain list. */
export function viewQuery(v: LineView): string {
  const sp = new URLSearchParams();
  if (v.sport) sp.set("sport", v.sport);
  if (v.year) sp.set("year", v.year);
  if (v.show !== "all") sp.set("show", v.show);
  if (v.sort !== "newest") sp.set("sort", v.sort);
  return sp.toString();
}

const newest = (a: RecordLine, b: RecordLine) => dayOf(b).localeCompare(dayOf(a));
const last = (v: number | null) => v ?? Infinity;
/** A clock reading only counts when the line has a place: beside "No time" it doesn't. An average is not one run's time. */
const countedTime = (l: RecordLine) => ((l.time_sec ?? 0) > 0 && !isTotal(l) && (!l.place || placeNumber(l.place) !== null) ? l.time_sec : null);
const upTo = (a: number | null, b: number | null) => (last(a) === last(b) ? 0 : last(a) - last(b));
const ORDER: Record<Sort, (a: RecordLine, b: RecordLine) => number> = {
  newest, oldest: (a, b) => -newest(a, b),
  money: (a, b) => (b.money ?? 0) - (a.money ?? 0) || newest(a, b),
  place: (a, b) => upTo(placeNumber(a.place), placeNumber(b.place)) || newest(a, b),
  fastest: (a, b) => upTo(countedTime(a), countedTime(b)) || newest(a, b),
};

export function applyView<T extends RecordLine>(lines: T[], v: LineView): T[] {
  return lines.filter((l) => (!v.sport || sportOf(l) === v.sport) && (!v.year || yearOf(l) === v.year)
    && (v.show === "all" || (v.show === "won" ? placeNumber(l.place) === 1 : gotPaid(l)))).sort(ORDER[v.sort]);
}
