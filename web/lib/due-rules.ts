// One "Due soon" list: what the calendar says is due, plus dates worked out from the last record when nothing is booked
// (farrier, dental, Coggins, deworming, vaccines). Also how a due date rolls forward when it is marked done.
// Pure functions, unit-tested in tests/unit/due-rules.test.mjs.
import { addDays, addMonths, daysBetween, shortDate } from "./care-dates.ts";
import { cogginsExpiry } from "./vaccines.ts";
import { DAYSHEET_DEFAULTS, type DaysheetRules } from "./daysheet-defaults.ts";

export type Source = { id: string; label: string; url: string; supports: string; checked: string };
export const SOURCES: Source[] = [
  { id: "umn-hooves", label: "University of Minnesota Extension: Caring for your horse's hooves", url: "https://extension.umn.edu/horse-care-and-management/caring-your-horses-hooves",
    supports: "trim or shoe at least every 6 to 8 weeks in summer, every 6 to 12 weeks in winter", checked: "checked 2026-12-16" },
  { id: "aaep-dental", label: "AAEP via USEF: every horse needs an annual dental exam", url: "https://usef.org/media/press-releases/3084_every-horse-needs-an-annual-dental-exam-says-the-american-association-of-equine-practitioners",
    supports: "a thorough oral examination at least once a year", checked: "checked 2026-12-16" },
  { id: "psu-coggins", label: "Penn State Extension: What is a Coggins test?", url: "https://extension.psu.edu/what-is-a-coggins-test", supports: "a Coggins result expires one year after the test date (state rules vary)", checked: "checked 2026-12-16" },
];

export type Category = "vaccine" | "deworm" | "farrier" | "dental" | "coggins" | "medicine" | "chore" | "gear" | "other";
export const CATEGORY_WORDS: Record<Category, string> = {
  vaccine: "Vaccine", deworm: "Deworming", farrier: "Farrier", dental: "Dental", coggins: "Coggins", medicine: "Medicine", chore: "Chore", gear: "Truck, trailer or gear", other: "Other",
};

const DAYS_IN_WEEK = 7;
const SNOOZE_MIN_DAYS = 1;

export type IntervalRule = { weeks?: number; months?: number; softWeeks?: number; words: string };

const YEAR_MONTHS = 12;
/** The source's own words when the gap is the usual year, plain words when Admin changed it. */
const monthWords = (months: number, yearly: string) => (months === YEAR_MONTHS ? yearly : `Every ${months} month${months === 1 ? "" : "s"}`);

/** Plain rule for each repeating care item: how long after the last one the next is due. */
export function intervalsOf(rules: DaysheetRules = DAYSHEET_DEFAULTS): Partial<Record<Category, IntervalRule>> {
  return {
    farrier: { weeks: rules.farrierWeeks, softWeeks: rules.farrierSoftWeeks, words: `Every ${rules.farrierSoftWeeks} to ${rules.farrierWeeks} weeks (University of Minnesota Extension)` },
    dental: { months: rules.dentalMonths, words: monthWords(rules.dentalMonths, "Once a year (AAEP)") },
    coggins: { months: rules.cogginsMonths, words: monthWords(rules.cogginsMonths, "A year after the test: states and shows vary") },
    deworm: { months: rules.dewormMonths, words: `About every ${rules.dewormMonths} months, or by fecal egg count` },
    vaccine: { months: rules.vaccineMonths, words: monthWords(rules.vaccineMonths, "Yearly, some every 6 months (AAEP)") },
  };
}

/** A rule's words in the middle of a sentence: only the first letter goes small, so names like AAEP keep their capitals. */
export const midSentence = (words = "") => words.charAt(0).toLowerCase() + words.slice(1);

export const INTERVALS: Partial<Record<Category, IntervalRule>> = intervalsOf();

export type Bucket = "overdue" | "today" | "week" | "later";
export const BUCKET_WORDS: Record<Bucket, string> = { overdue: "Overdue", today: "Today", week: "This week", later: "Later" };

export function bucketOf(dueOn: string, today: string, weekDays = DAYSHEET_DEFAULTS.dueWeekDays): Bucket {
  const d = daysBetween(today, dueOn);
  return d < 0 ? "overdue" : d === 0 ? "today" : d <= weekDays ? "week" : "later";
}

/** Which category a calendar item belongs to, from its area, kind and title. */
export function categoryOf(i: { area: string; kind: string; title: string; sourceKind?: string | null }): Category {
  const t = i.title.toLowerCase();
  if (i.sourceKind === "equipment") return "gear";
  if (i.kind === "medication") return "medicine";
  if (i.kind === "chore") return "chore";
  if (/coggins/.test(t) || i.kind === "coggins") return "coggins";
  if (i.area === "farrier" || /farrier|trim|shoe/.test(t)) return "farrier";
  if (i.area === "dental" || /dental|float/.test(t)) return "dental";
  if (/deworm|fecal|egg count|worm/.test(t) || i.kind === "deworm" || i.kind === "fecal_count") return "deworm";
  if (i.area === "vaccines" || /vaccin|shot|rabies|west nile|tetanus|flu\b/.test(t)) return "vaccine";
  return "other";
}

/** Next due date after something was done on `doneOn`. A custom number of days wins over the default for the category. */
export function rollNext(category: Category, doneOn: string, customDays?: number | null, rules: DaysheetRules = DAYSHEET_DEFAULTS): string | null {
  if (customDays && customDays > 0) return addDays(doneOn, Math.floor(customDays));
  const r = intervalsOf(rules)[category];
  if (!r) return null;
  return r.weeks ? addDays(doneOn, r.weeks * DAYS_IN_WEEK) : r.months ? addMonths(doneOn, r.months) : null;
}

export type LastRecord = { horseId: string; horseName: string; category: Category; kind: string; on: string; nextDueOn: string | null; expiresOn: string | null; title: string };

export type DueItem = {
  key: string; horseId: string | null; horseName: string | null; /** Only this member sees it. */ personal?: boolean; category: Category; title: string; dueOn: string; bucket: Bucket;
  /** From the calendar (can be marked done, snoozed) or worked out from the last record (can only be logged). */
  source: "calendar" | "worked-out"; eventId: string | null; occursAt: string | null; why: string | null; days: number;
};

/** Dates worked out from the latest record per horse and category, for what has no open calendar date. */
export function workedOutDue(last: LastRecord[], today: string, haveOpen: Set<string>, rules: DaysheetRules = DAYSHEET_DEFAULTS): DueItem[] {
  const intervals = intervalsOf(rules);
  const newest = new Map<string, LastRecord>();
  for (const r of last) {
    if (r.category !== "farrier" && r.category !== "dental" && r.category !== "coggins" && r.category !== "deworm" && r.category !== "vaccine") continue;
    const k = `${r.horseId}:${r.category}${r.category === "vaccine" ? `:${r.kind}` : ""}`;
    const cur = newest.get(k);
    if (!cur || r.on > cur.on) newest.set(k, r);
  }
  const out: DueItem[] = [];
  for (const [k, r] of newest) {
    if (haveOpen.has(`${r.horseId}:${r.category}`)) continue;
    const rule = intervals[r.category]!;
    const dueOn = r.nextDueOn ?? (r.category === "coggins" ? (r.expiresOn ?? cogginsExpiry(r.on)) : rollNext(r.category, r.on, null, rules));
    if (!dueOn) continue;
    const soon = r.category === "farrier" && !r.nextDueOn ? addDays(r.on, (rule.softWeeks ?? rules.farrierSoftWeeks) * DAYS_IN_WEEK) : dueOn;
    const flagOn = today >= soon && today < dueOn ? today : dueOn;
    out.push({ key: `w:${k}`, horseId: r.horseId, horseName: r.horseName, category: r.category, title: `${CATEGORY_WORDS[r.category]} due`, dueOn: flagOn,
      bucket: bucketOf(flagOn, today, rules.dueWeekDays), source: "worked-out", eventId: null, occursAt: null, why: `Last done ${shortDate(r.on, today)}. ${rule.words}.`, days: daysBetween(today, flagOn) });
  }
  return out;
}

export type CalendarLike = { id: string; animalId: string | null; area: string; kind: string; title: string; on: string; startsAt: string; occursAt: string; next: boolean; sourceKind?: string | null; allDay?: boolean };

/** Calendar items as due items. Repeating daily and hourly items (medicine doses) are shown once, at their next date. */
export function fromCalendar(items: CalendarLike[], names: Map<string, string>, today: string, rules: DaysheetRules = DAYSHEET_DEFAULTS): DueItem[] {
  const out: DueItem[] = [];
  for (const o of items) {
    if (!o.next) continue;
    const category = categoryOf(o);
    out.push({ key: `c:${o.id}:${o.occursAt}`, horseId: o.animalId, horseName: o.animalId ? names.get(o.animalId) ?? "A horse" : null, ...(o.kind === "personal" ? { personal: true } : {}), category, title: o.title, dueOn: o.on,
      bucket: bucketOf(o.on, today, rules.dueWeekDays), source: "calendar", eventId: o.id, occursAt: o.occursAt, why: null, days: daysBetween(today, o.on) });
  }
  return out;
}

const ORDER: Bucket[] = ["overdue", "today", "week", "later"];
export function groupDue<T extends DueItem>(items: T[]): { bucket: Bucket; items: T[] }[] {
  const sorted = [...items].sort((a, b) => a.dueOn.localeCompare(b.dueOn) || (a.horseName ?? "").localeCompare(b.horseName ?? ""));
  return ORDER.map((bucket) => ({ bucket, items: sorted.filter((i) => i.bucket === bucket) })).filter((g) => g.items.length > 0);
}

/** One list from calendar items and worked-out dates; a worked-out date is dropped when the calendar already has that horse and category open. */
export function buildDueList(cal: CalendarLike[], last: LastRecord[], names: Map<string, string>, today: string, rules: DaysheetRules = DAYSHEET_DEFAULTS): DueItem[] {
  const fromCal = fromCalendar(cal, names, today, rules);
  const open = new Set(fromCal.filter((i) => i.horseId).map((i) => `${i.horseId}:${i.category}`));
  return [...fromCal, ...workedOutDue(last, today, open, rules)];
}

export const snoozeTo = (today: string, days: number, maxDays = DAYSHEET_DEFAULTS.snoozeMaxDays) =>
  addDays(today, Math.max(SNOOZE_MIN_DAYS, Math.min(maxDays, Math.floor(days))));

export function filterDue(items: DueItem[], o: { horseId?: string | null; category?: Category | null }): DueItem[] {
  return items.filter((i) => (!o.horseId || i.horseId === o.horseId || !i.horseId) && (!o.category || i.category === o.category));
}
