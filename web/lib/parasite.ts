// Deworming by fecal egg count (FEC), following the AAEP Internal Parasite Control Guidelines. Pure functions,
// unit-tested in tests/unit/parasite.test.mjs. A guide for adult horses: foals, weanlings and yearlings follow their vet.
import { addMonths, addDays } from "./care-dates.ts";

export type Source = { id: string; label: string; url: string; supports: string; checked: string };
export const SOURCES: Source[] = [
  { id: "aaep-parasite", label: "AAEP Internal Parasite Control Guidelines (2024 update)", url: "https://aaep.org/wp-content/uploads/2024/05/Internal-Parasite-Guidelines_Updated.pdf",
    supports: "more than 500 eggs per gram (EPG) = high strongyle shedder; mature horses get one or two treatments a year as a baseline, high shedders one or two more; FEC once or twice a year; recheck 14 days after treatment, expect more than 95% fewer eggs; no FEC-based plan for foals, weanlings or yearlings", checked: "checked 2026-12-16" },
  { id: "uf-vm251", label: "University of Florida IFAS, Internal Parasites of Horses (VM251)", url: "https://ask.ifas.ufl.edu/publication/VM251",
    supports: "routine deworming not needed for adults until the strongyle count reaches about 200 to 500 EPG; test twice a year", checked: "checked 2026-12-16" },
];
export const LOW_BELOW = 200; // EPG: below this is a low shedder (UF: 200 to 500 is where treating starts). AAEP's own page states only the 500 line.
export const HIGH_ABOVE = 500; // EPG: AAEP "high strongyle shedder"
export const RECHECK_DAYS = 14; // AAEP: sample again 14 days after treatment
export const GOOD_REDUCTION = 95; // AAEP: more than 95% fewer eggs at 14 days

/** The lines Admin set. Without them, the published ones above. */
export type EggLines = { low: number; high: number; recheckDays: number; goodPercent: number };
export const EGG_LINES: EggLines = { low: LOW_BELOW, high: HIGH_ABOVE, recheckDays: RECHECK_DAYS, goodPercent: GOOD_REDUCTION };

export type Shedder = "low" | "moderate" | "high";
export const SHEDDER_WORDS: Record<Shedder, string> = { low: "Low shedder", moderate: "Moderate shedder", high: "High shedder" };

export function classifyFec(epg: number, eggs: EggLines = EGG_LINES): Shedder | null {
  if (!Number.isFinite(epg) || epg < 0) return null;
  return epg > eggs.high ? "high" : epg >= eggs.low ? "moderate" : "low";
}

/** Months to the next deworming and the next fecal count, by shedder group. High shedders: up to 4 treatments a year at most (baseline 1-2 plus 1-2 more). */
export const PLAN: Record<Shedder, { dewormMonths: number; fecMonths: number; words: string }> = {
  low: { dewormMonths: 12, fecMonths: 12, words: "Deworm once or twice a year (AAEP baseline) and test again in 6 to 12 months." },
  moderate: { dewormMonths: 6, fecMonths: 6, words: "Baseline of one or two treatments a year, and test again in about 6 months to watch the count." },
  high: { dewormMonths: 3, fecMonths: 6, words: "Baseline treatments plus one or two more through the season (up to about 4 a year), and a recheck count 14 days after each treatment. Ask your vet to pick the product." },
};

export type FecPlan = { shedder: Shedder | null; nextDewormOn: string | null; nextFecOn: string | null; words: string; youngHorse: boolean };

/** Next due dates from the latest count and the latest deworming. Horses under 5 get no count-based plan. */
export function fecPlan(o: { lastEpg: number | null; lastFecOn: string | null; lastDewormOn: string | null; ageYears: number | null; today: string; eggs?: EggLines }): FecPlan {
  if (o.ageYears != null && o.ageYears < 5) {
    return { shedder: null, nextDewormOn: null, nextFecOn: null, youngHorse: true,
      words: "AAEP does not use count-based deworming for foals, weanlings and yearlings. Young horses get treatments on a set schedule: ask your vet." };
  }
  if (o.lastEpg == null || o.lastFecOn == null) {
    return { shedder: null, nextDewormOn: null, nextFecOn: o.lastDewormOn ? null : o.today, youngHorse: false,
      words: "No egg count on file. Ask your vet for a fecal egg count: it sorts your horse into low, moderate or high shedder and sets how often to deworm." };
  }
  const shedder = classifyFec(o.lastEpg, o.eggs)!;
  const p = PLAN[shedder];
  const base = o.lastDewormOn && o.lastDewormOn > o.lastFecOn ? o.lastDewormOn : o.lastFecOn;
  return { shedder, nextDewormOn: addMonths(o.lastDewormOn ?? o.lastFecOn, p.dewormMonths), nextFecOn: addMonths(base, p.fecMonths), words: p.words, youngHorse: false };
}

/** The recheck date after a treatment. */
export const recheckOn = (dewormedOn: string, days = RECHECK_DAYS) => addDays(dewormedOn, days);

/** Fecal egg count reduction: percent fewer eggs after treatment. Null when the first count was 0. */
export function reductionPercent(beforeEpg: number, afterEpg: number): number | null {
  if (!(beforeEpg > 0) || !(afterEpg >= 0)) return null;
  return Math.round((1 - afterEpg / beforeEpg) * 1000) / 10;
}
export function reductionWords(pct: number | null, good = GOOD_REDUCTION): string {
  if (pct == null) return "Needs a first count above 0.";
  return pct > good ? `${pct}% fewer eggs: the dewormer worked as expected.` : `${pct}% fewer eggs: less than the ${good}% expected. Tell your vet: the worms may be resistant to this product.`;
}

/** Eggs per gram from what was typed ("250 eggs per gram", "EPG 1,150", "0"). Null when there is no number. */
export function parseEpg(text: string | null | undefined): number | null {
  const m = /(\d[\d,]*(?:\.\d+)?)/.exec(text ?? "");
  if (!m) return null;
  const n = Number((m[1] ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}
