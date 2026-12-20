// Pure helpers for the chat shortcuts (enter, order of go, volunteer, nominate, patterns). No imports, so unit tests can run them.
// The chat only builds links to screens that are already filled in; the member confirms by tapping on that screen.

const BARE_3 = 3;
const BARE_5 = 5;
const BARE_10 = 10;
const BARE_11 = 11;
const BARE_12 = 12;
const BARE_13 = 13;
const BARE_60 = 60;
const BARE_60000 = 60000;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A value from the address bar if it is a real id and one of the allowed ones; otherwise null (the screen ignores it). */
export const pickId = (v: unknown, allowed: Iterable<string>): string | null => {
  if (typeof v !== "string" || !UUID.test(v)) return null;
  for (const a of allowed) if (a.toLowerCase() === v.toLowerCase()) return a;
  return null;
};

export const entryHref = (o: { slug: string; classId?: string | null; animalId?: string | null }) => {
  const q = new URLSearchParams();
  if (o.classId) q.set("class", o.classId);
  if (o.animalId) q.set("horse", o.animalId);
  return `/events/${o.slug}${q.size ? `?${q}` : ""}#enter`;
};
export const followHref = (slug: string, name: string) => `/events/${slug}?follow=${encodeURIComponent(name.trim().slice(0, BARE_60))}#live`;
export const shiftHref = (slug: string, shiftId: string) => `/events/${slug}?shift=${shiftId}#volunteer`;
export const nominationHref = (slug: string, animalId?: string | null) => `/programs/${slug}${animalId ? `?horse=${animalId}` : ""}#nominate`;
export const patternHref = (key: string) => `/rules/patterns?p=${encodeURIComponent(key)}#pat-h`;
export const patternBookHref = (assoc: string) => `/rules/patterns?o=${encodeURIComponent(assoc)}#official-h`;

export const ordinal = (n: number) => {
  const t = n % 100;
  if (t >= BARE_11 && t <= BARE_13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % BARE_10] ?? "th"}`;
};

/** "about 40 minutes", "about 1 hour 5 minutes". Rounds to 5 minutes once past 10. */
export function minutesPhrase(mins: number): string {
  let m = Math.round(mins);
  if (m >= BARE_10) m = Math.round(m / BARE_5) * BARE_5;
  if (m < 1) return "less than a minute";
  if (m === 1) return "about a minute";
  if (m < BARE_60) return `about ${m} minutes`;
  const h = Math.floor(m / BARE_60), r = m % BARE_60;
  return `about ${h} ${h === 1 ? "hour" : "hours"}${r ? ` ${r} ${r === 1 ? "minute" : "minutes"}` : ""}`;
}

/** "You go 14th of 62, about 40 minutes." Time only when the office stored a ride time that is still ahead. No guessing. */
export function drawSentence(o: { position: number; total: number; rideAt?: string | null; now?: Date; className?: string | null }): string {
  const now = o.now ?? new Date();
  const at = o.rideAt ? new Date(o.rideAt) : null;
  const mins = at && !Number.isNaN(at.getTime()) ? (at.getTime() - now.getTime()) / BARE_60000 : null;
  const where = `You go ${ordinal(o.position)} of ${o.total}`;
  const inClass = o.className ? ` in ${o.className}` : "";
  if (mins == null) return `${where}${inClass}.`;
  if (mins < 0) return `${where}${inClass}. The posted time for your run has passed.`;
  return `${where}${inClass}, ${minutesPhrase(mins)}.`;
}

// ---------- Loose name matching (the member types "open 4D", the class is "Open 4D") ----------

const STOP = new Set(["the", "a", "an", "at", "in", "for", "my", "of", "and", "to", "show", "event", "class", "enter", "race", "races", "pattern", "patterns"]);
export const tokens = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").split(" ").filter((t) => t && !STOP.has(t));
/** 0 to 1: how much of the typed words appear in the candidate. Whole words only, so "1d" never matches "4d". */
export function matchScore(typed: string, candidate: string): number {
  const want = tokens(typed);
  if (!want.length) return 0;
  const have = new Set(tokens(candidate));
  return want.filter((t) => have.has(t)).length / want.length;
}
/** Best candidate above the cutoff, or null. When two tie at the top, returns null so the chat asks instead of guessing. */
export function bestMatch<T>(typed: string, items: T[], text: (t: T) => string, cutoff = 0.6): T | null {
  const scored = items.map((i) => ({ i, s: matchScore(typed, text(i)) })).filter((x) => x.s >= cutoff).sort((a, b) => b.s - a.s);
  if (!scored.length) return null;
  const [first, second] = scored;
  if (!first || (second && second.s === first.s)) return null;
  return first.i;
}
/** Candidates above the cutoff, best first. */
export function rankMatches<T>(typed: string, items: T[], text: (t: T) => string, cutoff = 0.5): T[] {
  return items.map((i) => ({ i, s: matchScore(typed, text(i)) })).filter((x) => x.s >= cutoff).sort((a, b) => b.s - a.s).map((x) => x.i);
}

export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** First and last day of a month, as yyyy-mm-dd. When the month has already passed this year, means next year. */
export function monthRange(month: number, year: number | null | undefined, today: Date = new Date()): { from: string; to: string } {
  const m = Math.min(BARE_12, Math.max(1, Math.round(month)));
  let y = year ?? today.getUTCFullYear();
  if (year == null && m < today.getUTCMonth() + 1) y += 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const p = (n: number) => String(n).padStart(2, "0");
  return { from: `${y}-${p(m)}-01`, to: `${y}-${p(m)}-${p(last)}` };
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** 0 to 6 for "Saturday", "sat", "Sat."; null for anything else. */
export function weekdayIndex(s: string | null | undefined): number | null {
  const t = (s ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (t.length < BARE_3) return null;
  const i = DAYS.findIndex((d) => d.startsWith(t) || t.startsWith(d));
  return i < 0 ? null : i;
}
/** Weekday (0 to 6) of an instant in a time zone. */
export function weekdayIn(iso: string, tz: string): number {
  const w = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz }).format(new Date(iso));
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(w);
}

// ---------- Patterns ----------

export type PatternRef = { key: string; name: string; event: string };
export type BookRef = { key: string; short: string; name: string; sports: string };
export type PatternTarget =
  | { kind: "pattern"; key: string; name: string }
  | { kind: "book"; key: string; short: string; number: string | null };

/** "NRHA pattern 1" -> the official NRHA pattern book (the app draws speed patterns only); "barrel pattern" -> the drawn pattern. */
export function patternTarget(query: string, patterns: PatternRef[], books: BookRef[]): PatternTarget | null {
  const q = query.toLowerCase();
  const num = /\b(?:pattern|no\.?|number|#)\s*#?\s*(\d{1,2}|[ab])\b/i.exec(q)?.[1] ?? /\b(\d{1,2})\b/.exec(q)?.[1] ?? null;
  const book = books.find((b) => new RegExp(`\\b${b.short.toLowerCase()}\\b`).test(q));
  if (book) return { kind: "book", key: book.key, short: book.short, number: num };
  const byKey = patterns.find((p) => new RegExp(`\\b${p.key}\\b`).test(q));
  if (byKey) return { kind: "pattern", key: byKey.key, name: byKey.name };
  const best = patterns.map((p) => ({ p, s: Math.max(matchScore(q, p.name), matchScore(q, p.event)) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)[0];
  if (best) return { kind: "pattern", key: best.p.key, name: best.p.name };
  const sport = books.find((b) => tokens(q).some((t) => t.length > BARE_3 && b.sports.toLowerCase().includes(t)));
  return sport ? { kind: "book", key: sport.key, short: sport.short, number: num } : null;
}
