// Days said in words: today, last Tuesday, 3 days ago, a week from today.
import { addDays, addMonths, daysBetween, weekday } from "../../../../../../../lib/care-dates.ts";
import { dayIndex, MONTH, WEEK, weekStart, YEAR_MONTHS, type Lean } from "./calendar.ts";
import { HOLIDAY_RULES } from "./holidays.ts";
import { smallNumber, SMALL_NUMBER } from "./number-words.ts";

export type Found = { day: string; sure: boolean } | null;
export type Rule = { pattern: RegExp; read: (m: RegExpExecArray, today: string, lean: Lean) => Found };

const FULL = "(sunday|monday|tuesday|wednesday|thursday|friday|saturday)";
const SHORTS = "(mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun)";
const UNIT = "(day|week|month|year)s?";
const COUNT = `(${SMALL_NUMBER}|\\d+|a couple(?: of)?)`;
const ANCHOR = `(?:yesterday|tomorrow|last \\w+|next \\w+|${FULL})`;
const TWO_DAYS = 2;
const none = () => null;
const at = (offset: number) => (_: RegExpExecArray, today: string): Found => ({ day: addDays(today, offset), sure: true });

/** `count` days, weeks, months or years from today. Months and years are rough, so never sure. */
function move(today: string, said: string, unit: string, way: 1 | -1): Found {
  const couple = said.startsWith("a couple"), n = couple ? 2 : smallNumber(said);
  if (!n) return null;
  const by = way * n, sure = !couple;
  if (unit === "day") return { day: addDays(today, by), sure };
  if (unit === "week") return { day: addDays(today, by * WEEK), sure };
  return { day: addMonths(today, unit === "month" ? by : by * YEAR_MONTHS), sure: false };
}

/** A weekday, with or without "last", "next", "this", "on". */
export function weekdayFrom(word: string, name: string, today: string, lean: Lean): Found {
  const want = dayIndex(name), back = (weekday(today) - want + WEEK) % WEEK, ahead = (want - weekday(today) + WEEK) % WEEK;
  if (word === "last" || word === "previous") return { day: addDays(today, -(back || WEEK)), sure: back > 0 };
  if (word === "past" || word === "this past") return { day: addDays(today, -(back || WEEK)), sure: true };
  if (word === "coming" || word === "this coming") return { day: addDays(today, ahead || WEEK), sure: true };
  if (word === "next") {
    const day = addDays(today, ahead || WEEK);
    return { day, sure: weekStart(day) !== weekStart(today) && daysBetween(today, day) > 1 };
  }
  if (word === "this") {
    const day = addDays(weekStart(today), want);
    return { day, sure: day === today || (lean === "past" ? day < today : day > today) };
  }
  return { day: addDays(today, lean === "past" ? -back : ahead), sure: back !== 0 };
}

const inWeek = (name: string, today: string, which: string): Found => {
  const want = dayIndex(name), day = addDays(weekStart(today), (which === "last" ? -WEEK : WEEK) + want);
  return { day, sure: want !== 0 };
};

/** Longest phrases first: what one rule takes, a later rule cannot. */
export const WORD_RULES: Rule[] = [
  { pattern: /\b(?:the )?day before yesterday\b/, read: at(-TWO_DAYS) },
  { pattern: /\b(?:the )?day after tomorrow\b/, read: at(TWO_DAYS) },
  { pattern: /\b(?:the )?night before last\b/, read: at(-TWO_DAYS) },
  ...HOLIDAY_RULES,
  // Forms this reader does not work out. Taken so that no part of them is read as a day.
  { pattern: /\b(?:(?:the )?other (?:day|night|week|morning|evening)|the (?:day|night|morning|week|month) (?:before|after)(?! (?:yesterday|tomorrow|last)\b) (?:the |that |my |our )?[a-z]+|the (?:day|night|morning) (?:before|after)\b(?=\s*(?:[.,?!]|$))|(?:a )?few (?:days|weeks|months) (?:ago|back)|(?:last|this|next|over the) weekend|(?:\d+|a|one|two|three) (?:days?|weeks?) prior)\b/, read: none },
  { pattern: new RegExp(`\\b(?:every|each)(?: other)? ${FULL}s?\\b|\\b${FULL}s\\b|\\bgood friday\\b`), read: none },
  { pattern: new RegExp(`\\b(?:first|second|third|fourth|fifth|last|1st|2nd|3rd|4th) ${FULL} (?:in|of) (?:the month|this month|last month|next month|${MONTH})\\b`), read: none },
  { pattern: new RegExp(`\\b(?:${FULL} )?(?:${COUNT} )?${UNIT} (?:ago ${ANCHOR}|from (?:last \\w+|next \\w+|${FULL}))\\b`), read: none },
  { pattern: new RegExp(`\\b${FULL} (?:week|(?:before|after) (?:last|next))\\b`), read: none },
  { pattern: new RegExp(`\\b${COUNT} ${UNIT} ago,? (?:on )?${FULL}\\b|\\bin ${COUNT} ${UNIT},? on ${FULL}\\b|\\b${FULL},? ${COUNT} ${UNIT} ago\\b`), read: none },
  { pattern: new RegExp(`\\b(last|next) week(?: on)? ${FULL}\\b`), read: (m, today) => inWeek(m[2]!, today, m[1]!) },
  { pattern: new RegExp(`\\b${FULL} (?:of )?(last|next) week\\b`), read: (m, today) => inWeek(m[1]!, today, m[2]!) },
  { pattern: new RegExp(`\\b${COUNT} ${UNIT} (?:from (today|now|tomorrow|yesterday))\\b`),
    read: (m, today) => move(addDays(today, m[3] === "tomorrow" ? 1 : m[3] === "yesterday" ? -1 : 0), m[1]!, m[2]!, 1) },
  { pattern: new RegExp(`(?<![\\d.,/])\\b${COUNT} ${UNIT} (?:ago|back)(?: today)?\\b`), read: (m, today) => move(today, m[1]!, m[2]!, -1) },
  { pattern: new RegExp(`\\bin ${COUNT} ${UNIT}\\b(?! (?:ago|from|back|before|after)\\b)`),
    read: (m, today, lean) => { const to = move(today, m[1]!, m[2]!, 1); return to && { day: to.day, sure: to.sure && lean === "future" }; } },
  { pattern: /\b(?:today|tonight|this (?:morning|afternoon|evening))\b/, read: at(0) },
  { pattern: /\b(?:yesterday|last night)\b/, read: at(-1) },
  { pattern: /\btomorrow\b/, read: at(1) },
  { pattern: new RegExp(`\\b(?:(this past|this coming|last|previous|past|coming|next|this|on) )?${FULL}\\b`),
    read: (m, today, lean) => weekdayFrom(m[1] ?? "", m[2]!, today, lean) },
  // Short day names are also plain words ("sat", "sun"), so they need a word in front and are never sure.
  { pattern: new RegExp(`\\b(last|next|this|on) ${SHORTS}\\b(?!')`),
    read: (m, today, lean) => { const to = weekdayFrom(m[1]!, m[2]!, today, lean); return to && { day: to.day, sure: false }; } },
];
