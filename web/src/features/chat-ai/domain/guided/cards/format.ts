// Dates, how long ago, and lists, in words a member reads.
import { daysBetween, longDate } from "../../../../../../lib/care-dates.ts";

const TWO_MONTHS = 60, MONTH_DAYS = 30, TWO_YEARS = 730, YEAR_DAYS = 365;
/** Longest list written out in a card. */
export const MOST_LISTED = 8;

export function ago(day: string, today: string): string {
  const n = daysBetween(day, today), away = Math.abs(n);
  if (n === 0) return "today";
  if (away === 1) return n > 0 ? "yesterday" : "tomorrow";
  const size = away < TWO_MONTHS ? `${away} days` : away < TWO_YEARS ? `about ${Math.round(away / MONTH_DAYS)} months` : `about ${Math.floor(away / YEAR_DAYS)} years`;
  return n > 0 ? `${size} ago` : `in ${size}`;
}

export const on = (day: string, today: string) => `${longDate(day)} (${ago(day, today)})`;

export function joined(words: readonly string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export const listed = (lines: readonly string[]) =>
  `${lines.slice(0, MOST_LISTED).join("; ")}${lines.length > MOST_LISTED ? `; and ${lines.length - MOST_LISTED} more` : ""}`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** " in 2026" style words for a card, from the period's own dates so it never depends on how it was typed. */
export function during(period: { start: string; end: string } | null): string {
  if (!period) return "";
  return period.start === period.end ? ` on ${longDate(period.start)}` : ` from ${longDate(period.start)} to ${longDate(period.end)}`;
}

/** The period in the member's own words, for the question a card answers. The card itself gives the dates. */
export const askedFor = (period: { start: string; end: string; words: string } | null) =>
  period?.words ? ` ${period.words}` : during(period);

export const within = (day: string, period: { start: string; end: string } | null) => !period || (day >= period.start && day <= period.end);

export const unread = (what: string) => `Your ${what} could not be read just now, so I can't say. Try again in a minute.`;
