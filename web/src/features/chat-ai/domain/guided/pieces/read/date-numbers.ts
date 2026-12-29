// Days written with a number: 2026-11-03, 11/3, Nov 3, 3 November, the 5th.
import { daysBetween } from "../../../../../../../lib/care-dates.ts";
import { ORDINAL, ordinalDay } from "./ordinals.ts";
import { MONTH, monthOf, nearest, shiftMonth, YEAR_MONTHS, yearOf, ymd, type Lean } from "./calendar.ts";

export type Numbered = { day: string; sure: boolean } | "bad" | null;
export type NumberRule = { pattern: RegExp; read: (m: RegExpExecArray, today: string, lean: Lean, said: string) => Numbered };

const FAR_DAYS = 270; // a day with no year this far off may be meant the other way
const NEAR_DAYS = 21; // and for "the 5th", with no month
const CENTURY = 100, THIS_CENTURY = 2000;
const PLAIN_WORD = /^(?:may|march|mar)$/;
const SUBJECT = /\b(?:i|we|you|they|he|she|it|who|that) $/;
const COUNTED = /^ (?:times?|x\b|horses?|miles?|days?|weeks?|months?|hours?|minutes?|min\b|laps?|scoops?|more|or|of them)\b/;
const DATE_LEAD = /(?:\b(?:on|since|from|until|by|of|for|the|date)|[,:]) $/;
const PART_WORD = /^ (?:an?|of|cups?|scoops?|hours?|hrs?|days?|weeks?|inch(?:es)?|in\b|miles?|doses?|tubes?|bags?|bales?|lbs?|pounds?|cc|ml|grams?)\b/;
const NEXT_WORD = /^(?:$|\s*[.,;!?)]|\s+(?:at|and|or|for|in the|to|with|when|i|we|he|she|they|it|was|is|morning|afternoon|evening|of (?:this|last|next) month)\b)/;

const year = (said: string | undefined) => (said === undefined ? null : Number(said) < CENTURY ? THIS_CENTURY + Number(said) : Number(said));

/** A month and day, with the year when it was said. */
function onDay(month: number, day: number, said: string | undefined, today: string, lean: Lean): Numbered {
  const given = year(said);
  if (given !== null) {
    const date = ymd(given, month, day);
    return date ? { day: date, sure: said!.length > 2 || given <= yearOf(today) + 1 } : "bad";
  }
  const date = nearest(month, day, today, lean);
  return date ? { day: date, sure: Math.abs(daysBetween(today, date)) <= FAR_DAYS } : "bad";
}

/** "the 5th": the nearest month that has it, or the month that was named after it. */
function onDate(day: number, which: string | undefined, today: string, lean: Lean): Numbered {
  if (which) {
    const to = shiftMonth(today, which === "last" ? -1 : which === "next" ? 1 : 0), date = ymd(to.year, to.month, day);
    return date ? { day: date, sure: true } : "bad";
  }
  for (let i = 0; i <= YEAR_MONTHS; i++) {
    const to = shiftMonth(today, lean === "past" ? -i : i), date = ymd(to.year, to.month, day);
    if (date && (lean === "past" ? date <= today : date >= today)) return { day: date, sure: Math.abs(daysBetween(today, date)) <= NEAR_DAYS };
  }
  return "bad";
}

/** "The first" and "the second" are more often a place in a list than a day. */
const SAID_ALONE = 10;

export const NUMBER_RULES: NumberRule[] = [
  { pattern: new RegExp(`\\b(?:the )?(${ORDINAL})(?: day)? of (${MONTH})\\b(?!')(?:,? (\\d{4})(?!\\w))?`), read: (m, today, lean) => onDay(monthOf(m[2]!), ordinalDay(m[1]!), m[3], today, lean) },
  { pattern: new RegExp(`(?<![\\w])(${MONTH})\\b,? (?:the )?(${ORDINAL})\\b(?:,? (\\d{4})(?!\\w))?`), read: (m, today, lean) => onDay(monthOf(m[1]!), ordinalDay(m[2]!), m[3], today, lean) },
  { pattern: new RegExp(`\\bthe (${ORDINAL})(?: of (this|last|next) month| (instant))?(?![\\w'-])`),
    read: (m, today, lean, said) => {
      const day = ordinalDay(m[1]!), which = m[3] ? "this" : m[2];
      return which || (day >= SAID_ALONE && NEXT_WORD.test(said.slice(m.index + m[0].length))) ? onDate(day, which, today, lean) : null;
    } },
  { pattern: /(?<![\w/.-])(\d{4})-(\d{1,2})-(\d{1,2})(?![\d/-]|\.\d)/,
    read: (m) => { const date = ymd(Number(m[1]), Number(m[2]), Number(m[3])); return date ? { day: date, sure: true } : "bad"; } },
  { pattern: /(?<![\w/.$-])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\w/]|\.\d)/,
    read: (m, today, lean, said) => {
      const month = Number(m[1]), day = Number(m[2]), before = said.slice(0, m.index), after = said.slice(m.index + m[0].length);
      if (m[3] === undefined && (month < 1 || month > YEAR_MONTHS || /\d $/.test(before) || PART_WORD.test(after))) return null;
      const found = onDay(month, day, m[3], today, lean);
      // A small top over a bigger bottom may be a part of something, not a day.
      if (m[3] === undefined && month < day && typeof found === "object" && found) return { day: found.day, sure: false };
      return found;
    } },
  { pattern: new RegExp(`(?<![\\w])(${MONTH})\\b\\.?,? (?:the )?(\\d{1,2})(st|nd|rd|th)?(?![\\w/:]|[.,]\\d)(?:,? (\\d{4})(?!\\w))?`),
    read: (m, today, lean, said) => {
      const found = onDay(monthOf(m[1]!), Number(m[2]), m[4], today, lean);
      if (!PLAIN_WORD.test(m[1]!) || m[3] !== undefined || m[4] !== undefined || found === "bad" || !found) return found;
      const before = said.slice(0, m.index);
      if (SUBJECT.test(before) || COUNTED.test(said.slice(m.index + m[0].length))) return null;
      return { day: found.day, sure: found.sure && DATE_LEAD.test(before) };
    } },
  { pattern: new RegExp(`(?<![\\w$.,:/-])(\\d{1,2})(st|nd|rd|th)?( of)? (${MONTH})\\b(?!')(?:,? (\\d{4})(?!\\w))?`),
    read: (m, today, lean, said) => {
      const marked = m[2] !== undefined || m[3] !== undefined || m[5] !== undefined;
      // "3 may be lame" is not a day.
      if (PLAIN_WORD.test(m[4]!) && !marked) return null;
      if (/^ \d/.test(said.slice(m.index + m[0].length))) return null;
      return onDay(monthOf(m[4]!), Number(m[1]), m[5], today, lean);
    } },
  { pattern: /\b(this|last|next) month,? (?:on )?the (\d{1,2})(?:st|nd|rd|th)(?![\w'-])/,
    read: (m, today, lean) => onDate(Number(m[2]), m[1], today, lean) },
  { pattern: /\bthe (\d{1,2})(?:st|nd|rd|th)(?: of (this|last|next) month)?(?![\w'-])/,
    read: (m, today, lean, said) => (m[2] || NEXT_WORD.test(said.slice(m.index + m[0].length)) ? onDate(Number(m[1]), m[2], today, lean) : null) },
];
