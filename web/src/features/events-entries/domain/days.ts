import { DAY_MS, FRIDAY, WEEK_DAYS } from "../config/finder.ts";

// Calendar days as "2027-01-09" text, counted in UTC so a time zone never moves a show to the day before.
const at = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const ymdOf = (ms: number) => new Date(ms).toISOString().slice(0, "2027-01-09".length);
const MONTH_TEXT = "2027-01".length;

export const plusDays = (ymd: string, n: number) => ymdOf(at(ymd) + n * DAY_MS);
export const weekday = (ymd: string) => new Date(at(ymd)).getUTCDay();
export const monthOf = (ymd: string) => ymd.slice(0, MONTH_TEXT);
export const isMonth = (s: string | undefined): s is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(s ?? "");

export function plusMonths(month: string, n: number): string {
  const [y = 0, m = 1] = month.split("-").map(Number);
  return monthOf(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString());
}
export function monthSpan(month: string): { from: string; to: string } {
  return { from: `${month}-01`, to: plusDays(`${plusMonths(month, 1)}-01`, -1) };
}
export function monthName(month: string, withYear = true): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", ...(withYear ? { year: "numeric" } : {}) }).format(new Date(`${month}-01T12:00:00Z`));
}
/** Friday to Sunday of this week; on a Saturday or Sunday, what is left of it. */
export function weekendSpan(today: string): { from: string; to: string } {
  const d = weekday(today);
  const toSunday = d === 0 ? 0 : WEEK_DAYS - d;
  return { from: d === 0 || d > FRIDAY ? today : plusDays(today, FRIDAY - d), to: plusDays(today, toSunday) };
}
/** Whole weeks, Sunday first, that cover a month. */
export function monthWeeks(month: string): string[][] {
  const { from, to } = monthSpan(month);
  const weeks: string[][] = [];
  for (let day = plusDays(from, -weekday(from)); day <= to; day = plusDays(day, WEEK_DAYS)) {
    weeks.push(Array.from({ length: WEEK_DAYS }, (_, i) => plusDays(day, i)));
  }
  return weeks;
}
export const covers = (e: { starts_on: string; ends_on: string | null }, day: string) => e.starts_on <= day && (e.ends_on ?? e.starts_on) >= day;

/** Two shows on the same day: the pairs a member has to choose between. */
export function clashes<T extends { id: string; starts_on: string; ends_on: string | null }>(rows: T[]): [T, T][] {
  const out: [T, T][] = [];
  rows.forEach((a, i) => rows.slice(i + 1).forEach((b) => {
    if (a.id !== b.id && a.starts_on <= (b.ends_on ?? b.starts_on) && b.starts_on <= (a.ends_on ?? a.starts_on)) out.push([a, b]);
  }));
  return out;
}
