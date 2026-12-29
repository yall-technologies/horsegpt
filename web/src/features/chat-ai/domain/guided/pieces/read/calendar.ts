// Calendar sums and month and day names, shared by the date, period and time readers. Weeks start Sunday.
import { addDays, isYmd, weekday } from "../../../../../../../lib/care-dates.ts";

export const WEEK = 7, YEAR_MONTHS = 12;
const SEARCH_YEARS = 8; // far enough to find the next Feb 29
export type Lean = "past" | "future";

export const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const SHORT = 3;
export const MONTH = `(?:${MONTH_NAMES.join("|")}|sept|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)`;
export const monthOf = (name: string) => 1 + MONTH_NAMES.findIndex((m) => m.startsWith(name.slice(0, SHORT)));
export const dayIndex = (name: string) => DAY_NAMES.findIndex((d) => d.startsWith(name.slice(0, SHORT)));

const two = (n: number) => String(n).padStart(2, "0");
/** A real day as YYYY-MM-DD, or null (Feb 30). */
export function ymd(year: number, month: number, day: number): string | null {
  const text = `${String(year).padStart(SEARCH_YEARS / 2, "0")}-${two(month)}-${two(day)}`;
  return isYmd(text) ? text : null;
}
export const yearOf = (date: string) => Number(date.split("-")[0]);
export const monthNumber = (date: string) => Number(date.split("-")[1]);

/** A month and day with no year: the latest not after today, or the next not before it. Null if no year has it. */
export function nearest(month: number, day: number, today: string, lean: Lean): string | null {
  const step = lean === "past" ? -1 : 1;
  for (let i = 0; i <= SEARCH_YEARS; i++) {
    const date = ymd(yearOf(today) + step * i, month, day);
    if (date && (lean === "past" ? date <= today : date >= today)) return date;
  }
  return null;
}

/** The month `by` months from this day's month. */
export function shiftMonth(date: string, by: number): { year: number; month: number } {
  const count = yearOf(date) * YEAR_MONTHS + monthNumber(date) - 1 + by;
  return { year: Math.floor(count / YEAR_MONTHS), month: (count % YEAR_MONTHS) + 1 };
}
export function monthSpan(year: number, month: number): { start: string; end: string } {
  const next = shiftMonth(ymd(year, month, 1)!, 1);
  return { start: ymd(year, month, 1)!, end: addDays(ymd(next.year, next.month, 1)!, -1) };
}
export const weekStart = (date: string) => addDays(date, -weekday(date));

/** A day read from words, and the way one kind of wording is read. */
export type Found = { day: string; sure: boolean } | null;
export type Rule = { pattern: RegExp; read: (m: RegExpExecArray, today: string, lean: Lean) => Found };
