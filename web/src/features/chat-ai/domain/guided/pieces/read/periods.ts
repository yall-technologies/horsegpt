// Stretches of time: this month, last 30 days, since June, in 2025. Both ends included.
import { addDays, addMonths, weekday } from "../../../../../../../lib/care-dates.ts";
import { fold, type Span } from "../words.ts";
import { MONTH, monthNumber, monthOf, monthSpan, shiftMonth, WEEK, weekStart, YEAR_MONTHS, yearOf, ymd } from "./calendar.ts";
import { datesIn } from "./dates.ts";
import { smallNumber, SMALL_NUMBER } from "./number-words.ts";
import { scanner } from "./scan.ts";

export type Period = Span & { start: string; end: string; words: string };
type Ends = { start: string; end: string } | null;

const CENTURY = 2000, MID_MONTH = 14, SATURDAY = 6, DECEMBER = YEAR_MONTHS, YEAR_END_DAY = 31;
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
  // Looking ahead, "the next two weeks" runs to the same weekday two weeks on, so nothing on it is left out.
  const short = way < 0 ? 1 : 0;
  const far = unit === "day" ? addDays(today, way * (n - short))
    : unit === "week" ? addDays(today, way * (n * WEEK - short))
    : addDays(addMonths(today, way * n * (unit === "year" ? YEAR_MONTHS : 1)), short);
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

/** The first month of each season. Winter runs into the next year. */
const SEASONS: Record<string, number> = { spring: 3, summer: 6, fall: 9, autumn: 9, winter: 12 };
const SEASON_MONTHS = 3;

/** This year's season; "last" is the latest one over, "next" the first not begun. */
function season(word: string | undefined, name: string, today: string): { start: string; end: string } {
  const first = SEASONS[name]!, span = (year: number) => {
    const end = shiftMonth(ymd(year, first, 1)!, SEASON_MONTHS - 1);
    return { start: ymd(year, first, 1)!, end: monthSpan(end.year, end.month).end };
  };
  let year = yearOf(today);
  // Before December, "this winter" is the one that began last December.
  if (name === "winter" && span(year).start > today) year -= 1;
  if (word === "last") while (span(year).end >= today) year -= 1;
  if (word === "next") while (span(year).start <= today) year += 1;
  return span(year);
}

const COUNT = `(${SMALL_NUMBER}|\\d+)`, UNIT = "(week|month|year)";
type Rule = { pattern: RegExp; read: (m: RegExpExecArray, today: string) => Ends };
const none = () => null;

/** Saturday and Sunday. On a weekend day itself, "this" and "last" could each be either, so neither is read. */
function weekendOf(word: string, today: string): Ends {
  const day = weekday(today);
  if (day === 0 || day === SATURDAY) return null;
  const start = addDays(weekStart(today), word === "last" ? -1 : SATURDAY);
  return { start, end: addDays(start, 1) };
}
const QUARTER_MONTHS = 3, QUARTERS = 4;
/** Three months of the calendar year, `by` quarters from the one today is in. */
function quarter(today: string, by: number): { start: string; end: string } {
  const at = Math.floor((monthNumber(today) - 1) / QUARTER_MONTHS) + by, year = yearOf(today) + Math.floor(at / QUARTERS);
  return numbered(year, ((at % QUARTERS) + QUARTERS) % QUARTERS);
}
const numbered = (year: number, index: number) => ({ start: monthSpan(year, index * QUARTER_MONTHS + 1).start, end: monthSpan(year, index * QUARTER_MONTHS + QUARTER_MONTHS).end });

const RULES: Rule[] = [
  { pattern: /\b(?:(last|previous|this|current)|(?:the )?(?:most recent(?:ly)?|last) (?:completed|full|finished)|(?:the )?(?:most recently completed)) quarter\b/, read: (m, today) => quarter(today, /^(?:this|current)$/.test(m[1] ?? "") ? 0 : -1) },
  { pattern: /\bq([1-4])(?: (?:of )?((?:19|20)\d\d))?\b/, read: (m, today) => {
    const year = m[2] ? Number(m[2]) : yearOf(today), span = numbered(year, Number(m[1]) - 1);
    return m[2] || span.start <= today ? span : numbered(year - 1, Number(m[1]) - 1);
  } },
  { pattern: /\bquarters?\b(?! (?:horse|mile|turn|sheet|crack|till|past|to|after|of an? (?:hour|mile))\b)/, read: none },
  { pattern: /\b(?:from|ago) (?:today|yesterday)\b/, read: none },
  // "the first of October" after since is that month's own first day.
  { pattern: new RegExp(`\\bsince (?:the )?(?:first|1st|start|beginning)(?: day)? of (${MONTH})\\b(?: (\\d{4}))?`),
    read: (m, today) => { const start = named(monthOf(m[1]!), m[2], undefined, today).start; return start <= today ? { start, end: today } : null; } },
  // "The next week" is the days from today, not the next one on the calendar page.
  { pattern: /\b(?:(?:the|this) (?:next|coming)|the upcoming) (week|month|year)\b(?! (?:before|after)\b)/, read: (m, today) => rolling("next", 1, m[1]!, today) },
  { pattern: /\bthe week ahead\b/, read: (_, today) => rolling("next", 1, "week", today) },
  { pattern: new RegExp(`\\b(?:between|from) (?:now|today) (?:and|to|till|until|through) (?:like |about )?(?:the )?(middle|end) of (?:next )?(${MONTH})\\b`), read: (m, today) => {
    const span = named(monthOf(m[2]!), undefined, "next", today);
    return { start: today, end: m[1] === "end" ? span.end : addDays(span.start, MID_MONTH) };
  } },
  // Parts and ranges this reader does not work out. Taken so that no piece of them is read alone.
  { pattern: new RegExp(`\\b(?:end|start|beginning|middle|half|rest|first|last|same)(?: (?:week|weekend|day))? of (?:the )?(?:(?:this|last|next) )?(?:week|month|year|${MONTH})\\b(?: \\d{4})?`), read: none },
  { pattern: /\b(?:week|month|year) before last\b|\bthis time last (?:week|month|year)\b/, read: none },
  { pattern: new RegExp(`\\b(?:from |between |since )?${MONTH}(?: \\d{4})? ?(?:-|to|through|thru|until|and|or) ?${MONTH}\\b(?: \\d{4})?`), read: none },
  { pattern: /\b(?:(this past|this|last|next)|(?:in|during|over) the) (spring|summer|fall|autumn|winter)\b(?! (?:shots?|worming|vaccines?)\b)/,
    read: (m, today) => season(m[1] === "this past" ? "last" : m[1], m[2]!, today) },
  { pattern: /\bso far this (week|month|year)\b|\bthis (week|month|year) so far\b/,
    read: (m, today) => ({ start: calendar("this", (m[1] ?? m[2])!, today).start, end: today }) },
  { pattern: /\b(?:during|in|for|over) (?:the )?(?:calendar )?year ((?:19|20)\d\d)\b/, read: (m) => wholeYear(Number(m[1])) },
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
  { pattern: /\b(last|past|previous|next) couple (?:of )?(day|week|month|year)s?\b/, read: (m, today) => rolling(m[1]!, 2, m[2]!, today) },
  { pattern: /(?:\b(?:in|during|for) )?(?<![\w])'(2\d)\b(?!')/, read: (m) => (new RegExp(`(?:${MONTH}|\\d)\\.?,? $`).test(m.input.slice(0, m.index)) ? null : wholeYear(CENTURY + Number(m[1]))) },
  { pattern: /\b(this|the|last) weekend\b/, read: (m, today) => weekendOf(m[1]!, today) },
  // "Over the course of the current year", "this whole year", "the entire month": a way of pointing at a stretch, and its unit.
  { pattern: new RegExp(`\\b(?:(?:over|during|in|for|throughout|across|within) )?(?:(?:the )?(?:whole |entire |full )?(?:course|span|length) of )?(?:the |this |all )*(?:(?:whole|entire|full) )?(?:of )?(this|the current|the present|this current) (?:(?:whole|entire|full|calendar) )*${UNIT}\\b`),
    read: (m, today) => calendar("this", m[2]!, today) },
  { pattern: new RegExp(`\\b(?:the |this )?(?:(?:previous|prior) |last (?:whole|entire|full|calendar) )(?:(?:whole|entire|full|calendar) )*${UNIT}\\b`), read: (m, today) => calendar("last", m[1]!, today) },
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

/** "Since the last time": counted from the one before, which the answer itself says. */
const SINCE_LAST = /^since (?:the )?(?:last|previous) ?(?:time|one|reading|check|weigh\w*|visit)?\s*$/;

function read(message: string, today: string): { found: Period[]; unread: Span[] } {
  const low = fold(message), scan = scanner(low), found: Period[] = [], unread: Span[] = [];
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
      else if (rule.read === none && !SINCE_LAST.test(m[0])) unread.push(span);
    });
  }
  return { found: found.sort((a, b) => a.from - b.from), unread };
}

export const periodsIn = (message: string, today: string): Period[] => read(message, today).found;
/** Stretches of time that were said but not worked out. An answer that leaves one out is an answer to something else. */
export const unreadPeriods = (message: string, today: string): Span[] => read(message, today).unread;
