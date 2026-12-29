// Date helpers for care records and the calendar. Dates are "YYYY-MM-DD" strings in the member's own time zone;
// times are stored as UTC timestamps and shown in that zone. Safe on server and client.

export const DEFAULT_TZ = "America/Chicago";

export function safeTz(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TZ;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz; } catch { return DEFAULT_TZ; }
}

/** The calendar date of a moment in a time zone. */
export function ymdIn(d: Date | string, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
}

export function todayIn(tz: string) { return ymdIn(new Date(), tz); }

/** "7:00 AM" in the time zone. */
export function timeIn(d: Date | string, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(d));
}

const DAY_MS = 86_400_000;

/** How far a time zone's clocks are ahead of UTC at a moment, in ms (Denver in winter: -7 hours). */
function zoneOffset(at: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
    .formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute")) - at;
}

/**
 * A wall-clock date and time in a time zone, as a UTC ISO string.
 * On the morning the clocks change:
 * - a time the clocks skip (2:30 AM in spring) is saved as the same time after the jump, 3:30 AM;
 * - a time that comes twice (1:30 AM in fall) is the first one, unless `twice` asks for the second.
 */
export function zonedToUtc(ymd: string, hm: string | null, tz: string, twice: "first" | "second" = "first"): string {
  const [y = 0, m = 0, d = 0] = ymd.split("-").map(Number);
  const [hh, mm] = (hm || "12:00").split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  // The same clock time by the zone's clocks a day before and a day after. They differ only around a change.
  const before = wall - zoneOffset(wall - DAY_MS, tz), after = wall - zoneOffset(wall + DAY_MS, tz);
  const shows = (at: number) => at + zoneOffset(at, tz) === wall;
  const useAfter = after !== before && shows(after) && (twice === "second" || !shows(before));
  return new Date(useAfter ? after : before).toISOString();
}

const parse = (ymd: string) => { const [y = 0, m = 0, d = 0] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(ymd: string, n: number) { const d = parse(ymd); d.setUTCDate(d.getUTCDate() + n); return fmt(d); }
export function addMonths(ymd: string, n: number) {
  const d = parse(ymd); const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fmt(d);
}
export function daysBetween(a: string, b: string) { return Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000); }
export function weekday(ymd: string) { return parse(ymd).getUTCDay(); }
export function startOfWeek(ymd: string) { return addDays(ymd, -weekday(ymd)); }
export function startOfMonth(ymd: string) { return ymd.slice(0, 8) + "01"; }
export function isYmd(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parse(s).getTime()) && fmt(parse(s)) === s;
}

const F = (o: Intl.DateTimeFormatOptions, locale = "en-US") => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o });
/** "Dec 27" (adds the year when it is not this year). */
export function shortDate(ymd: string, today?: string, locale?: string) {
  const sameYear = !today || ymd.slice(0, 4) === today.slice(0, 4);
  return F(sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }, locale).format(parse(ymd));
}
/** "Apr 6, 2026" */
export function longDate(ymd: string) { return F({ month: "short", day: "numeric", year: "numeric" }).format(parse(ymd)); }
/** "Tuesday, December 15" */
export function dayTitle(ymd: string, locale?: string) { return F({ weekday: "long", month: "long", day: "numeric" }, locale).format(parse(ymd)); }
/** "Wed, Dec 16" */
export function dayShort(ymd: string) { return F({ weekday: "short", month: "short", day: "numeric" }).format(parse(ymd)); }
export function monthTitle(ymd: string) { return F({ month: "long", year: "numeric" }).format(parse(ymd)); }
export function weekdayShort(ymd: string) { return F({ weekday: "short" }).format(parse(ymd)); }

/** "Today", "Tomorrow", "In 12 days", "3 days overdue", "Yesterday". Words, so status never relies on color. */
export function dueWords(ymd: string, today: string, lang: "en" | "es" = "en") {
  const n = daysBetween(today, ymd);
  if (lang === "es") {
    if (n === 0) return "Hoy";
    if (n === 1) return "Mañana";
    if (n === -1) return "1 día de atraso";
    if (n < 0) return `${-n} días de atraso`;
    if (n < 45) return `En ${n} días`;
    const m = Math.round(n / 30);
    return m < 12 ? `En ${m} meses` : `En ${Math.round(n / 365)} año${n >= 547 ? "s" : ""}`;
  }
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "1 day overdue";
  if (n < 0) return `${-n} days overdue`;
  if (n < 45) return `In ${n} days`;
  const months = Math.round(n / 30);
  return months < 12 ? `In ${months} months` : `In ${Math.round(n / 365)} year${n >= 547 ? "s" : ""}`;
}

export type DueTone = "overdue" | "soon" | "ok";
export function dueTone(ymd: string, today: string, soonDays = 14): DueTone {
  const n = daysBetween(today, ymd);
  return n < 0 ? "overdue" : n <= soonDays ? "soon" : "ok";
}

// Repeat rules use a small part of the iCalendar RRULE format: FREQ=DAILY|WEEKLY|MONTHLY|YEARLY;INTERVAL=n;COUNT=n
export type Repeat = { freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"; interval: number; count?: number };
export function parseRepeat(rule: string | null | undefined): Repeat | null {
  if (!rule) return null;
  const parts = Object.fromEntries(rule.replace(/^RRULE:/, "").split(";").map((p) => p.split("=") as [string, string]));
  const freq = parts.FREQ as Repeat["freq"];
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) return null;
  const interval = Math.max(1, Math.min(520, Number(parts.INTERVAL) || 1));
  const count = parts.COUNT ? Math.max(1, Math.min(1000, Number(parts.COUNT))) : undefined;
  return { freq, interval, count };
}
export function repeatRule(r: Repeat) { return `FREQ=${r.freq};INTERVAL=${r.interval}${r.count ? `;COUNT=${r.count}` : ""}`; }
export function stepDate(ymd: string, r: Repeat, times = 1) {
  if (r.freq === "DAILY") return addDays(ymd, r.interval * times);
  if (r.freq === "WEEKLY") return addDays(ymd, 7 * r.interval * times);
  if (r.freq === "MONTHLY") return addMonths(ymd, r.interval * times);
  return addMonths(ymd, 12 * r.interval * times);
}
export function repeatWords(rule: string | null | undefined) {
  const r = parseRepeat(rule);
  if (!r) return null;
  const unit = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[r.freq];
  const every = r.interval === 1 ? `Every ${unit}` : `Every ${r.interval} ${unit}s`;
  return r.count ? `${every}, ${r.count} times` : every;
}

/** Dates of a repeating series from `first` that fall in [from, to], stopping at `until` (inclusive) and the COUNT. */
export function occurrences(first: string, rule: string | null, from: string, to: string, until?: string | null, max = 400): string[] {
  const r = parseRepeat(rule);
  if (!r) return first >= from && first <= to ? [first] : [];
  const out: string[] = [];
  let i = 0;
  // Jump close to `from` for long-running daily series.
  if (first < from && r.freq === "DAILY") i = Math.max(0, Math.floor(daysBetween(first, from) / r.interval) - 1);
  for (; out.length < max; i++) {
    if (r.count && i >= r.count) break;
    const d = stepDate(first, r, i);
    if (d > to || (until && d > until)) break;
    if (d >= from) out.push(d);
  }
  return out;
}

/** "Dec 15, 2026" for a "YYYY-MM-DD" date (or full ISO string). Returns the input unchanged if it isn't a date. */
export function fmtDay(v: string | Date | null | undefined): string {
  if (!v) return "";
  const s = typeof v === "string" ? v : v.toISOString();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return typeof v === "string" && /^\d{4}$/.test(v) ? v : String(v);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(new Date(Date.UTC(+(m[1] ?? ""), +(m[2] ?? "") - 1, +(m[3] ?? ""))));
}
