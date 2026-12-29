import { addDays, startOfMonth, startOfWeek } from "../../../../lib/care-dates.ts";
// The days a leaderboard covers.
export const SPANS = [["day", "Today"], ["week", "This week"], ["month", "This month"], ["year", "This year"], ["all", "All time"]] as const;
export type Span = (typeof SPANS)[number][0];
export const isSpan = (s: string | undefined): s is Span => SPANS.some(([k]) => k === s);
const FIRST_DAY = "2020-01-01", YEAR = 4;
export function spanDates(s: Span, today: string): { from: string; to: string } {
  const from = { day: today, week: startOfWeek(today), month: startOfMonth(today), year: `${today.slice(0, YEAR)}-01-01`, all: FIRST_DAY }[s];
  return { from, to: today };
}
export const daysBack = (today: string, days: number) => ({ from: addDays(today, 1 - days), to: today });
export const SCOPES = [["all", "Everybody"], ["friends", "Friends"], ["following", "People I follow"]] as const;
export type Scope = (typeof SCOPES)[number][0];
export const isScope = (s: string | undefined): s is Scope => SCOPES.some(([k]) => k === s);
