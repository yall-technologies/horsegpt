// The days a report covers, read from the address: ?range=month|year|last-year|90|own&from=&to=
import { addDays } from "../../../../lib/care-dates.ts";
import { YMD } from "../config/money-limits.ts";

export const RANGES = [["month", "This month"], ["year", "This year"], ["last-year", "Last year"], ["90", "Last 90 days"], ["own", "Own dates"]] as const;
export type RangeKey = (typeof RANGES)[number][0];
export type Range = { key: RangeKey; from: string; to: string };
type Params = { range?: string | string[]; from?: string | string[]; to?: string | string[] };

const NINETY_DAYS = 90;
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** An unknown or half-filled choice opens this year. Own dates given backwards are turned around. */
export function rangeOf(sp: Params, today: string): Range {
  const year = Number(today.slice(0, YMD.year));
  const key = RANGES.find(([k]) => k === sp.range)?.[0] ?? "year";
  if (key === "month") return { key, from: `${today.slice(0, YMD.month)}-01`, to: today };
  if (key === "last-year") return { key, from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
  if (key === "90") return { key, from: addDays(today, 1 - NINETY_DAYS), to: today };
  if (key === "own" && isDay(sp.from) && isDay(sp.to)) return sp.from <= sp.to ? { key, from: sp.from, to: sp.to } : { key, from: sp.to, to: sp.from };
  return { key: "year", from: `${year}-01-01`, to: today };
}
