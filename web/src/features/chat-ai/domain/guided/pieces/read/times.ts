import { fold, type Span } from "../words.ts";
import { scanner } from "./scan.ts";

export type TimeFound = Span & { time: string; sure: boolean };

const HALF_DAY = 12, LAST_HOUR = 23, LAST_MINUTE = 59;
const UNSURE_BEFORE = /(?:\b(?:around|about|before|after|by|until|till|or|not|maybe|between)|~|\d\s*(?:-|to|and|or))\s*(?:at )?$/;
const UNSURE_AFTER = /^(?:ish\b|\s*-\s*\d| (?:or|to) \d|\?)/;
const NOT_A_TIME = "(?!\\w|[.,:/-]\\d|\\s*(?:%|am\\b|pm\\b|years?|yrs?|months?|weeks?|days?|hours?|minutes?|min\\b|lbs?|pounds|dollars|bucks|miles?|feet|hands|percent|degrees|horses?|of\\b|\\/))";

const clock = (hour: number, minute: number) => `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
/** An hour said with "am" or "pm". */
const halfDay = (hour: number, late: boolean) => (hour % HALF_DAY) + (late ? HALF_DAY : 0);

type Read = { time: string; sure: boolean } | null;
type Rule = { pattern: RegExp; read: (m: RegExpExecArray) => Read };

function twelve(hourSaid: string, minuteSaid: string | undefined, late: boolean, sure = true): Read {
  const hour = Number(hourSaid), minute = Number(minuteSaid ?? 0);
  return hour >= 1 && hour <= HALF_DAY && minute <= LAST_MINUTE ? { time: clock(halfDay(hour, late), minute), sure } : null;
}

const RULES: Rule[] = [
  // "half past 3" and "10 to 4pm" are not read.
  { pattern: /\b(?:half|quarter|\d{1,2}) (?:past|after|before|of|till?|(?<=(?:half|quarter) )to) \d{1,2}(?::\d\d)?(?: ?[ap]\.?m\b\.?)?/, read: () => null },
  { pattern: /(?<![\w.:/$])(\d{1,2})(?::(\d\d))? ?([ap])\.?m(?![a-z0-9])\.?/, read: (m) => twelve(m[1]!, m[2], m[3] === "p") },
  { pattern: /(?<![\w.:/$])(\d{1,2})(?::(\d\d))?(?: o'clock)? (?:in the (morning|afternoon|evening)|(at night|tonight))\b/,
    read: (m) => twelve(m[1]!, m[2], m[3] !== "morning", !m[4] || Number(m[1]) !== HALF_DAY) },
  { pattern: /\b(?:12 )?noon\b/, read: () => ({ time: clock(HALF_DAY, 0), sure: true }) },
  { pattern: /\b(?:12 )?midnight\b/, read: () => ({ time: clock(0, 0), sure: false }) },
  { pattern: /(?<![\w.:/$])(\d{1,2}):(\d\d)(?![\w:]|\.\d)/,
    read: (m) => {
      const hour = Number(m[1]), minute = Number(m[2]);
      if (hour > LAST_HOUR || minute > LAST_MINUTE) return null;
      return { time: clock(hour, minute), sure: hour > HALF_DAY || hour === 0 || m[1]!.startsWith("0") };
    } },
  { pattern: new RegExp(`(?<=\\bat )(\\d{1,2})(?: o'clock)?${NOT_A_TIME}`),
    read: (m) => (Number(m[1]) >= 1 && Number(m[1]) <= LAST_HOUR ? { time: clock(Number(m[1]), 0), sure: Number(m[1]) > HALF_DAY } : null) },
];

/** Clock times as HH:MM. Not sure when neither am nor pm can be told. */
export function timesIn(message: string): TimeFound[] {
  const low = fold(message), scan = scanner(low), found: TimeFound[] = [];
  for (const rule of RULES) {
    scan.each(rule.pattern, (m, span) => {
      const read = rule.read(m);
      if (!read) return;
      const sure = read.sure && !UNSURE_BEFORE.test(low.slice(0, span.from)) && !UNSURE_AFTER.test(low.slice(span.to));
      found.push({ time: read.time, sure, ...span });
    });
  }
  return found.sort((a, b) => a.from - b.from);
}
