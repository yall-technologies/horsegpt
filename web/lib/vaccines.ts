// AAEP core and risk-based vaccines with their intervals, and Coggins expiry. Pure functions, unit-tested in
// tests/unit/vaccines.test.mjs. The vet decides what your horse needs: this only keeps the dates.
import { addMonths, daysBetween } from "./care-dates.ts";
import { plainNegative, positivesFirst } from "./coggins-plain.ts";
import { cleanResult } from "./coggins-words.ts";

export type Source = { id: string; label: string; url: string; supports: string; checked: string };
export const SOURCES: Source[] = [
  { id: "aaep-chart", label: "AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)", url: "https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf",
    supports: "core (tetanus, EEE/WEE, West Nile, rabies) and risk-based vaccines, first-year series gaps and booster intervals", checked: "checked 2026-12-16" },
  { id: "psu-coggins", label: "Penn State Extension: What is a Coggins test?", url: "https://extension.psu.edu/what-is-a-coggins-test",
    supports: "a Coggins result expires one year after the test date; Pennsylvania asks for a test within 12 months; every state wants proof for interstate travel", checked: "checked 2026-12-16" },
];

export type Vaccine = {
  key: string; name: string; core: boolean;
  /** Months to the yearly booster. */
  boosterMonths: number;
  /** Shorter interval the AAEP says to consider for some horses, in months. */
  shortMonths?: number; shortWhy?: string;
  /** First-time series, in words. */
  series: string;
};
export const VACCINES: Vaccine[] = [
  { key: "tetanus", name: "Tetanus", core: true, boosterMonths: 12, series: "2 doses 4 to 6 weeks apart. Booster after a deep wound, or before surgery if the last dose was over 6 months ago." },
  { key: "eee_wee", name: "Eastern and Western sleeping sickness (EEE/WEE)", core: true, boosterMonths: 12, shortMonths: 6, shortWhy: "horses under 5, or where mosquito season is long", series: "2 doses 4 to 6 weeks apart. Booster each year before mosquito season." },
  { key: "wnv", name: "West Nile", core: true, boosterMonths: 12, shortMonths: 6, shortWhy: "where mosquito season is long", series: "2 doses 4 to 6 weeks apart. Booster each year before mosquito season." },
  { key: "rabies", name: "Rabies", core: true, boosterMonths: 12, series: "1 dose, then every year." },
  { key: "influenza", name: "Flu (influenza)", core: false, boosterMonths: 12, shortMonths: 6, shortWhy: "horses under 5, or horses that travel and mix with others", series: "Killed vaccine: 2 or 3 doses 3 to 4 weeks apart. Nasal vaccine: 1 dose." },
  { key: "ehv", name: "Rhino (EHV-1 and EHV-4)", core: false, boosterMonths: 12, shortMonths: 6, shortWhy: "horses under 5, breeding farms, busy show horses", series: "2 or 3 doses 3 to 4 weeks apart. Mares: 5th, 7th and 9th month of pregnancy." },
  { key: "strangles", name: "Strangles", core: false, boosterMonths: 12, series: "Killed: 3 doses 3 weeks apart. Nasal: 2 doses 2 to 3 weeks apart. Booster yearly or before a likely exposure." },
  { key: "botulism", name: "Botulism", core: false, boosterMonths: 12, series: "3 doses 4 weeks apart, then every year." },
  { key: "phf", name: "Potomac horse fever", core: false, boosterMonths: 6, shortMonths: 4, shortWhy: "high-risk areas (3 to 4 months)", series: "2 doses 3 to 4 weeks apart, then every 6 to 12 months." },
  { key: "eva", name: "Equine viral arteritis (EVA)", core: false, boosterMonths: 12, series: "Only when risk is high. Test stallions first. Breeding stallions get a yearly booster at least 3 to 4 weeks before breeding." },
  { key: "anthrax", name: "Anthrax", core: false, boosterMonths: 12, series: "2 doses 3 to 4 weeks apart, then yearly. Only where anthrax is a risk." },
];
export const vaccineByKey = (k: string, list: Vaccine[] = VACCINES) => list.find((v) => v.key === k) ?? null;
export const CORE = VACCINES.filter((v) => v.core);
export const RISK_BASED = VACCINES.filter((v) => !v.core);

/** Find a vaccine from what was typed on a record ("West Nile / EWT Innovator" -> wnv, eee_wee, tetanus). A combination shot matches several. */
export function vaccinesIn(text: string | null | undefined): string[] {
  const s = (text ?? "").toLowerCase();
  const out: string[] = [];
  const has = (...w: string[]) => w.some((x) => s.includes(x));
  if (has("tetanus", "ewt", "4-way", "4 way", "5-way", "5 way", "innovator", "tet ")) out.push("tetanus");
  if (has("eee", "wee", "sleeping", "encephal", "ewt", "4-way", "4 way", "5-way", "5 way", "innovator")) out.push("eee_wee");
  if (has("west nile", "wnv", "ewt-w", "4-way", "4 way", "5-way", "5 way", "innovator")) out.push("wnv");
  if (has("rabies")) out.push("rabies");
  if (has("influenza", "flu", "5-way", "5 way")) out.push("influenza");
  if (has("rhino", "ehv", "herpes", "5-way", "5 way")) out.push("ehv");
  if (has("strangles")) out.push("strangles");
  if (has("botulism")) out.push("botulism");
  if (has("potomac", "phf")) out.push("phf");
  if (has("arteritis")) out.push("eva");
  if (has("anthrax")) out.push("anthrax");
  return [...new Set(out)];
}

export type VaccineStatus = { vaccine: Vaccine; lastOn: string | null; dueOn: string | null; days: number | null; state: "never" | "overdue" | "soon" | "ok" };

/** Where one vaccine stands for a horse. shortInterval = use the shorter AAEP interval. soonDays = how early to flag. */
export function vaccineStatus(v: Vaccine, lastOn: string | null, today: string, shortInterval = false, soonDays = 30): VaccineStatus {
  if (!lastOn) return { vaccine: v, lastOn: null, dueOn: null, days: null, state: "never" };
  const months = shortInterval && v.shortMonths ? v.shortMonths : v.boosterMonths;
  const dueOn = addMonths(lastOn, months);
  const days = daysBetween(today, dueOn);
  return { vaccine: v, lastOn, dueOn, days, state: days < 0 ? "overdue" : days <= soonDays ? "soon" : "ok" };
}

// ---- Coggins -----------------------------------------------------------------
export const COGGINS_MONTHS = 12;
export const COGGINS_STATE_NOTE = "A Coggins is usually good for 12 months, but rules vary by state and by show or barn: some ask for a newer test (often within 6 months). Check the state you are going to.";

/** The day a Coggins stops counting (a year after the test). */
export const cogginsExpiry = (testedOn: string, months = COGGINS_MONTHS) => addMonths(testedOn, months);

/** The end date saved with a Coggins, read as event check-in reads it: the paper's own date, or else the day the next test is due. */
export const cogginsEndDate = (expiresOn?: string | null, nextDueOn?: string | null) => expiresOn ?? nextDueOn ?? null;

/** The last day a Coggins counts: its saved end date, or a year when it has none, as at event check-in. Never past Admin's months from the test, so a mistyped year can't make it last longer. */
export const cogginsLastDay = (testedOn: string, endsOn?: string | null, months = COGGINS_MONTHS) =>
  [endsOn ?? cogginsExpiry(testedOn), cogginsExpiry(testedOn, months)].sort()[0] as string;

/** A lab may write "non-reactive" for negative and "reactive" for positive. */
const plain = (result: unknown) => String(result ?? "").replace(/\b(non[\s-]?|un)reactive\b/gi, "negative").replace(/\breactive\b/gi, "positive");

/** A result that says the horse has the disease. It never counts as a good paper, however new it is. "Positivo" and "Positiva" count too. */
export const isPositive = (result: unknown) => cleanResult(String(result ?? "")) === "positive" || (/\bpos(itive)?\b/i.test(plain(result)) && !/\b(not|non)[ -]?pos/i.test(plain(result)));

/** Words that only say a test isn't back yet. */
const STILL_OUT = /\b(wait(ing)?|pending|await(ing)?|still|yet|on|for|from|at|to|in|by|the|a|is|are|it|come|back|sent|drawn|blood|state|vet|labs?|laboratory|results?|tests?|coggins|eia|agid|elisa)\b/gi;
/** A test the lab still has, and nothing else: "Positive, confirmation pending", "+, pending" and "Suspect, pending" say more, so they aren't just waiting. */
export const isWaiting = (result: unknown) => {
  const said = String(result ?? "");
  return /\b(wait(ing)?|pending)\b/i.test(said) && !/[^\s.,;:()/-]/.test(said.replace(STILL_OUT, ""));
};

/** The Coggins that decides for a horse, newest first: the newest one, as at event check-in, and on one test day a positive before a negative. Only one that is still at the lab is looked past, and only to keep warning about a positive under it. */
export function decidingCoggins<T>(saved: readonly T[], dayOf: (t: T) => string, resultOf: (t: T) => unknown): T | undefined {
  const tests = positivesFirst(saved, dayOf, resultOf);
  const answered = tests.find((t) => !isWaiting(resultOf(t)));
  return answered && isPositive(resultOf(answered)) ? answered : tests[0];
}

/** Only a plain negative makes a good paper: the one list in coggins-plain.ts, the same as the database's. Blank, suspect, possible, hoped-for, retest and rejected ones don't. */
export const isNegative = (result: unknown) => plainNegative(result) && !isPositive(result);
/** The day to print after "good until" for a Coggins with a saved end date, or null: only a plain negative is good until anything. */
export const cogginsGoodUntil = (testedOn: string, result: unknown, endsOn: string | null | undefined, months?: number) => (endsOn && isNegative(result) ? cogginsLastDay(testedOn, endsOn, months) : null);
export const unclearWords = (result: unknown) => (String(result ?? "").trim() ? "The result isn't a clear negative, so it doesn't count yet. Look at the paper and add it again with its result." : "No result written down, so it doesn't count yet. Look at the paper and add it again with its result.");

export type CogginsStatus = { expiresOn: string; days: number; state: "positive" | "waiting" | "expired" | "unclear" | "soon" | "ok" };
export function cogginsStatus(testedOn: string, today: string, soonDays = 45, o: { result?: unknown; months?: number; expiresOn?: string | null } = {}): CogginsStatus {
  const expiresOn = cogginsLastDay(testedOn, o.expiresOn, o.months);
  const days = daysBetween(today, expiresOn);
  return { expiresOn, days, state: isPositive(o.result) ? "positive" : isWaiting(o.result) ? "waiting" : days < 0 ? "expired" : !isNegative(o.result) ? "unclear" : days <= soonDays ? "soon" : "ok" };
}
