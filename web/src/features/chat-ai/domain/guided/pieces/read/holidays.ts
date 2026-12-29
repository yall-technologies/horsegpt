// The holidays people count from, and the day after or before one.
import { addDays, weekday } from "../../../../../../../lib/care-dates.ts";
import { WEEK, ymd, yearOf, type Lean, type Rule } from "./calendar.ts";

const JAN = 1, MAY = 5, JULY = 7, SEPT = 9, OCT = 10, NOV = 11, DEC = 12;
const LAST_DAY = 31, EVE = 24, CHRISTMAS = 25;
const MONDAY = 1, THURSDAY = 4, FOURTH = 4;
const fixed = (month: number, day: number) => (year: number) => ymd(year, month, day)!;
/** The nth weekday of a month. */
const nth = (n: number, day: number, month: number) => (year: number) => {
  const first = ymd(year, month, 1)!;
  return addDays(first, ((day - weekday(first) + WEEK) % WEEK) + (n - 1) * WEEK);
};
/** The last Monday of May. */
const memorial = (year: number) => { const end = ymd(year, MAY, LAST_DAY)!; return addDays(end, -((weekday(end) - MONDAY + WEEK) % WEEK)); };

const DAYS: [string, (year: number) => string][] = [
  ["christmas eve|xmas eve", fixed(DEC, EVE)], ["(?:christmas|xmas)(?: day)?", fixed(DEC, CHRISTMAS)], ["thanksgiving(?: day)?", nth(FOURTH, THURSDAY, NOV)],
  ["new year'?s eve", fixed(DEC, LAST_DAY)], ["new year'?s day", fixed(JAN, 1)], ["halloween", fixed(OCT, LAST_DAY)], ["(?:independence day|the fourth of july|the 4th of july)", fixed(JULY, FOURTH)],
  ["labor day", nth(1, MONDAY, SEPT)], ["memorial day", memorial],
];
const NEAREST_YEARS = [-1, 0, 1];
function nearest(of: (year: number) => string, today: string, lean: Lean): string {
  const all = NEAREST_YEARS.map((by) => of(yearOf(today) + by));
  return lean === "past" ? all.filter((d) => d <= today).at(-1)! : all.find((d) => d >= today)!;
}

/** A holiday is a day only where one is said: "Thanksgiving ride" and "Christmas party" are names of things. */
const LEAD = "(?<=\\b(?:since|on|by|until|till|before|after|this|last|over|at) )", TAIL = "(?=\\s*(?:[.,!?;:)]|$)|\\s+(?:i|we|he|she|it|they|and|to|through|thru|how|what|when|lol|morning|night|with|for|at|on)\\b)";
export const HOLIDAY_RULES: Rule[] = DAYS.flatMap(([name, of]): Rule[] => [
  { pattern: new RegExp(`\\b(?:the )?day (after|before) (?:${name})(?![\\w'])`), read: (m, today, lean) => {
    const by = m[1] === "after" ? 1 : -1, day = [-1, 0, 1].map((y) => addDays(of(yearOf(today) + y), by));
    const near = lean === "past" ? day.filter((d) => d <= today).at(-1) : day.find((d) => d >= today);
    return near ? { day: near, sure: true } : null;
  } },
  { pattern: new RegExp(`${LEAD}(?:${name})(?![\\w'])${TAIL}`), read: (_, today, lean) => ({ day: nearest(of, today, lean), sure: true }) },
]);
