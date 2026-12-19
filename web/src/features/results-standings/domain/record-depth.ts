// W37 (RS-39): deeper rider and horse records, worked out on read from the lines we hold. Monthly money (for the
// chart), place rate per season (results in the money over results), wins at finals and championships (named by
// the event or class, and the page says so), and sorting of the full list. Pure.
import type { ResultLine } from "./published-types.ts";

export type Month = { month: string; money: number };
export type SeasonRate = { year: string; results: number; paid: number; rate: number };
export const SORTS = ["date", "money", "place", "time"] as const;
export type Sort = (typeof SORTS)[number];
const MONTH_CHARS = "yyyy-mm".length;
const YEAR_CHARS = "yyyy".length;

// Money by month, oldest first, for the most recent `months` months that have a result.
export function monthlyMoney(lines: ResultLine[], months: number): Month[] {
  const by = new Map<string, number>();
  for (const l of lines) {
    const m = l.event_date?.slice(0, MONTH_CHARS);
    if (!m || m.length < MONTH_CHARS) continue;
    by.set(m, (by.get(m) ?? 0) + (l.money ?? 0));
  }
  return [...by.entries()].map(([month, money]) => ({ month, money })).sort((a, b) => a.month.localeCompare(b.month)).slice(-Math.max(0, months));
}

export function placeRates(lines: ResultLine[]): SeasonRate[] {
  const by = new Map<string, { results: number; paid: number }>();
  for (const l of lines) {
    const y = l.event_date?.slice(0, YEAR_CHARS);
    if (!y) continue;
    const t = by.get(y) ?? { results: 0, paid: 0 };
    t.results++;
    if ((l.money ?? 0) > 0) t.paid++;
    by.set(y, t);
  }
  return [...by.entries()].map(([year, t]) => ({ year, ...t, rate: t.results ? t.paid / t.results : 0 })).sort((a, b) => b.year.localeCompare(a.year));
}

const TITLE = /\b(finals?|championships?|champion)\b/i;
export const finalsWins = (lines: ResultLine[]) => lines.filter((l) => l.place === "1" && TITLE.test(`${l.event_name ?? ""} ${l.class_name ?? ""}`));

const num = (v: string | null) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : Number.MAX_SAFE_INTEGER; };
export function sortLines(lines: ResultLine[], sort: string | undefined): ResultLine[] {
  const s = [...lines];
  if (sort === "money") return s.sort((a, b) => (b.money ?? 0) - (a.money ?? 0));
  if (sort === "place") return s.sort((a, b) => num(a.place) - num(b.place));
  if (sort === "time") return s.sort((a, b) => (a.time_sec && a.time_sec > 0 ? a.time_sec : Number.MAX_SAFE_INTEGER) - (b.time_sec && b.time_sec > 0 ? b.time_sec : Number.MAX_SAFE_INTEGER));
  return s;
}
