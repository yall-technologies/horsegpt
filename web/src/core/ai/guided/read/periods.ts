// Stretches of time: this month, last 30 days, since June, in 2025. Both ends included.
import { addDays, addMonths } from "../../../../../lib/care-dates.ts";
import { fold, type Span } from "../words.ts";
import { MONTH, monthNumber, monthOf, monthSpan, shiftMonth, WEEK, weekStart, YEAR_MONTHS, yearOf, ymd } from "./calendar.ts";
import { datesIn } from "./dates.ts";
import { smallNumber, SMALL_NUMBER } from "./number-words.ts";
import { scanner } from "./scan.ts";

export type Period = Span & { start: string; end: string; words: string };
type Ends = { start: string; end: string } | null;

const DECEMBER = YEAR_MONTHS, YEAR_END_DAY = 31;
const wholeYear = (year: number) => ({ start: ymd(year, 1, 1)!, end: ymd(year, DECEMBER, YEAR_END_DAY)! });

/** This, last or next week, month or year. */
function calendar(word: string, unit: string, today: string): { start: string; end: string } {
  const by = word === "last" ? -1 : word === "next" ? 1 : 0;
  if (unit === "week") {
    const start = addDays(weekStart(today), by * WEEK);
    return { start, end: addDays(start, WEEK - 1) };
  }
  if (unit === "year") return wholeYear(yearOf(today) + by);
  const to = shiftMonth(today, by);
  return monthSpan(to.year, to.month);
}

/** The days up to today (or from it), counted back from today. */
function rolling(word: string, n: number, unit: string, today: string): Ends {
  const way = word === "next" ? 1 : -1;
  if (!n) return null;
  const far = unit === "day" ? addDays(today, way * (n - 1))
    : unit === "week" ? addDays(today, way * (n * WEEK - 1))
    : addDays(addMonths(today, way * n * (unit === "year" ? YEAR_MONTHS : 1)), -way);
  return way < 0 ? { start: far, end: today } : { start: today, end: far };
}

/** A named month: with its year, or the latest one that has begun. "last" skips the one we are in. */
function named(month: number, year: string | undefined, word: string | undefined, today: string) {
  if (year) return monthSpan(Number(year), month);
  const now = monthNumber(today);
  if (word === "next") return monthSpan(yearOf(today) + (month > now ? 0 : 1), month);
  if (word === "this") return monthSpan(yearOf(today), month);
  const begun = word === "last" ? month < now : month <= now;
  return monthSpan(yearOf(today) - (begun ? 0 : 1), month);
}

const COUNT = `(${SMALL_NUMBER}|\\d+)`, UNIT = "(week|month|year)";
type Rule = { pattern: RegExp; read: (m: RegExpExecArray, today: string) => Ends };
const none = () => null;

const RULES: Rule[] = [
  { pattern: /\b(?:from|ago) (?:today|yesterday)\b/, read: none },
  // Parts and ranges this reader does not work out. Taken so that no piece of them is read alone.
  { pattern: new RegExp(`\\b(?:end|start|beginning|middle|half|rest|first|last|same)(?: (?:week|weekend|day))? of (?:the )?(?:(?:this|last|next) )?(?:week|month|year|${MONTH})\\b(?: \\d{4})?`), read: none },
  { pattern: /\b(?:week|month|year) before last\b|\bthis time last (?:week|month|year)\b/, read: none },
  { pattern: new RegExp(`\\b(?:from |between |since )?${MONTH}(?: \\d{4})? ?(?:-|to|through|thru|until|and|or) ?${MONTH}\\b(?: \\d{4})?`), read: none },
  { pattern: /\bso far this (week|month|year)\b|\bthis (week|month|year) so far\b/,
    read: (m, today) => ({ start: calendar("this", (m[1] ?? m[2])!, today).start, end: today }) },
  { pattern: /\byear to date\b/, read: (_, today) => ({ start: wholeYear(yearOf(today)).start, end: today }) },
  { pattern: /\bsince (last|this) (week|month|year)\b/, read: (m, today) => ({ start: calendar(m[1]!, m[2]!, today).start, end: today }) },
  { pattern: new RegExp(`\\bsince (?:(last) )?(${MONTH})\\b(?!\\.?,? (?:the )?\\d{1,2}(?!\\d))(?: (\\d{4}))?`),
    read: (m, today) => { const start = named(monthOf(m[2]!), m[3], m[1], today).start; return start <= today ? { start, end: today } : null; } },
  { pattern: /\bsince ((?:19|20)\d\d)(?![\w/-]|[.,]\d)/,
    read: (m, today) => (Number(m[1]) <= yearOf(today) ? { start: wholeYear(Number(m[1])).start, end: today } : null) },
  // "since Tuesday", "since Nov 3": only when the day is certain.
  { pattern: /\bsince [^.;!?]+/, read: none },
  { pattern: new RegExp(`\\b(last|past|previous|next) ${COUNT} (day|week|month|year)s?\\b`),
    read: (m, today) => rolling(m[1]!, smallNumber(m[2]!), m[3]!, today) },
  { pattern: new RegExp(`\\b(?:past|(?<=the )last) ${UNIT}\\b`), read: (m, today) => rolling("past", 1, m[1]!, today) },
  { pattern: new RegExp(`\\b(this|last|next) ${UNIT}\\b`), read: (m, today) => calendar(m[1]!, m[2]!, today) },
  { pattern: new RegExp(`\\b(?:(in|during|for|of) )?(?:(last|this|next) )?(${MONTH})\\b(?!')\\.?(?!,? (?:the )?\\d{1,2}(?!\\d)|,? ?'\\d)(?:,? (?:of )?(\\d{4})(?!\\w))?`),
    read: (m, today) => {
      const [, lead, word, name, year] = m;
      const plain = /^(?:may|march|mar)$/.test(name!);
      if (!year && !(plain ? lead === "in" || lead === "during" : lead || word)) return null;
      if (/\d(?:st|nd|rd|th)?(?: of)? $/.test(m.input.slice(0, m.index))) return null;
      return named(monthOf(name!), year, word, today);
    } },
  { pattern: /\b(?:in|during) ((?:19|20)\d\d)(?![\w/-]|[.,]\d)(?! (?:dollars|bucks|lbs|pounds|feet|meters))/, read: (m) => wholeYear(Number(m[1])) },
  { pattern: /\btoday\b/, read: (_, today) => ({ start: today, end: today }) },
  { pattern: /\byesterday\b/, read: (_, today) => ({ start: addDays(today, -1), end: addDays(today, -1) }) },
];

export function periodsIn(message: string, today: string): Period[] {
  const low = fold(message), scan = scanner(low), found: Period[] = [];
  const add = (span: Span, ends: { start: string; end: string }) => found.push({ ...ends, words: message.slice(span.from, span.to), ...span });
  const days = datesIn(message, today, "past");
  for (const since of low.matchAll(/\bsince /g)) {
    const day = days.find((d) => d.from === since.index + since[0].length);
    if (!day?.sure || day.day > today) continue;
    const span = { from: since.index, to: day.to };
    scan.used.push(span);
    add(span, { start: day.day, end: today });
  }
  for (const rule of RULES) {
    scan.each(rule.pattern, (m, span) => {
      const ends = rule.read(m, today);
      if (ends) add(span, ends);
    });
  }
  return found.sort((a, b) => a.from - b.from);
}
