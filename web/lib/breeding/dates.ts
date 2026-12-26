import { need } from "../../src/core/data/need.ts";
// Breeding and foaling dates: gestation, due-date countdown, foal watch, pregnancy-check plan, heat cycles,
// foal milestones and growth. Pure helpers (no server imports): screens, data functions and unit tests share them.
// Figures are common guidance for horses, not a vet's plan. Screens say so and point to the member's vet.

const parse = (ymd: string) => { const [y = 0, m = 0, d = 0] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = (d: Date) => d.toISOString().slice(0, 10);
export function plusDays(ymd: string, n: number) { const d = parse(ymd); d.setUTCDate(d.getUTCDate() + n); return fmt(d); }
export function dayDiff(a: string, b: string) { return Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000); }
export const isDay = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parse(s).getTime()) && fmt(parse(s)) === s;

/** The day counts behind every date here. Admin changes them (Breeding settings); these are the starting values. */
export type BreedingRules = {
  typical: number; early: number; late: number; checkDays: number[]; shotDays: number[]; preFoalShotDays: number;
  cycleDays: number; heatDays: number; watchDays: number; standMinutes: number; nurseMinutes: number; placentaMinutes: number;
};
export const START_RULES: BreedingRules = {
  typical: 340, early: 320, late: 370, checkDays: [14, 30, 45, 60], shotDays: [150, 210, 270], preFoalShotDays: 35,
  cycleDays: 21, heatDays: 5, watchDays: 30, standMinutes: 60, nurseMinutes: 120, placentaMinutes: 180,
};
/** "14, 30, 60" as day counts, smallest first. Anything that isn't a believable day is left out. */
export const dayList = (text: string, fallback: number[]): number[] => {
  const days = [...new Set(text.split(/[^0-9]+/).filter(Boolean).map(Number).filter((d) => d > 0 && d < 420))].sort((a, b) => a - b);
  return days.length ? days : fallback;
};

/** The last breeding (or ovulation) date of a list of bred dates. */
export function lastBred(dates: (string | null | undefined)[]): string | null {
  const ok = dates.filter(isDay).sort();
  return ok.length ? (ok[ok.length - 1] ?? "") : null;
}

export type Due = { due: string; early: string; late: string; foalWatch: string; typical: number };

/** Due date and normal range from the last breeding date. Foal watch starts at the early end. */
export function dueFrom(lastBredOn: string, r: BreedingRules = START_RULES): Due {
  return {
    due: plusDays(lastBredOn, r.typical), early: plusDays(lastBredOn, r.early), late: plusDays(lastBredOn, r.late),
    foalWatch: plusDays(lastBredOn, r.early), typical: r.typical,
  };
}
/** The breeding day a vet's own due date counts back to, so every other date matches it. */
export const bredDayFor = (dueOn: string, r: BreedingRules = START_RULES) => plusDays(dueOn, -r.typical);

export type Countdown = {
  daysToDue: number;         // negative once past the due date
  daysPregnant: number;
  phase: "early" | "middle" | "late" | "foal_watch" | "overdue" | "past_range";
  words: string;             // "212 days to go", "Due today", "6 days past the due date"
  phaseWords: string;        // "Foal watch"
};

/** Plain-words countdown to the due date for a mare bred on lastBredOn, as of today. */
export function countdown(lastBredOn: string, today: string, r: BreedingRules = START_RULES): Countdown {
  const d = dueFrom(lastBredOn, r);
  const daysToDue = dayDiff(today, d.due);
  const daysPregnant = dayDiff(lastBredOn, today);
  const phase: Countdown["phase"] = today > d.late ? "past_range" : daysToDue < 0 ? "overdue" : today >= d.foalWatch ? "foal_watch"
    : daysPregnant >= 230 ? "late" : daysPregnant >= 110 ? "middle" : "early";
  const words = daysToDue > 1 ? `${daysToDue} days to go` : daysToDue === 1 ? "Due tomorrow" : daysToDue === 0 ? "Due today"
    : `${-daysToDue} day${daysToDue === -1 ? "" : "s"} past the due date`;
  return { daysToDue, daysPregnant, phase, words, phaseWords: phaseWords(phase, r.late) };
}

const phaseWords = (phase: Countdown["phase"], late: number) => ({
  early: "Early pregnancy",
  middle: "Mid pregnancy",
  late: "Last trimester",
  foal_watch: "Foal watch",
  overdue: `Past the due date (still normal up to day ${late})`,
  past_range: `Past day ${late}: call your vet`,
})[phase];

export type PlannedCheck = { key: string; day: number; on: string; label: string; why: string; recordKind: "ultrasound" | "pregnancy_check" | "vaccine_note" };

const CHECK_WORDS: [upTo: number, tail: string, why: string][] = [
  [20, "ultrasound", "Is she in foal? Twins are easiest to fix now."],
  [35, "check (heartbeat)", "Heartbeat seen; early loss is most common before this."],
  [50, "check", "Catches a loss while there is still time to breed again."],
  [Infinity, "check", "Confirms the pregnancy is holding."],
];
const DAYS_PER_MONTH = 30;

/**
 * The usual check plan after a breeding (common guidance; the member's vet may use another plan): pregnancy checks,
 * the pregnant mare's rhino (EHV-1) shots and pre-foaling shots before the due date. The days are Admin settings.
 */
export function checkPlan(lastBredOn: string, r: BreedingRules = START_RULES): PlannedCheck[] {
  return [
    ...r.checkDays.map((day): PlannedCheck => {
      const [, tail, why] = need(CHECK_WORDS.find(([upTo]) => day <= upTo), "check words");
      return { key: `d${day}`, day, on: plusDays(lastBredOn, day), label: `${day}-day ${tail}`, why, recordKind: tail === "ultrasound" ? "ultrasound" : "pregnancy_check" };
    }),
    ...r.shotDays.map((day): PlannedCheck => ({ key: `s${day}`, day, on: plusDays(lastBredOn, day), label: `Rhino (EHV-1) shot, month ${Math.round(day / DAYS_PER_MONTH)}`, why: "Usual pregnant-mare shot. Ask your vet.", recordKind: "vaccine_note" })),
    { key: "pre", day: r.typical - r.preFoalShotDays, on: plusDays(lastBredOn, r.typical - r.preFoalShotDays), label: "Pre-foaling shots", why: "Before foaling, so the foal gets protection from the first milk.", recordKind: "vaccine_note" },
  ];
}

const CHECK_SLACK = 7;   // a check this many days early or late still counts as that one
const CHECK_GIVE_UP = 21; // long past and never logged: don't nag

/** The next planned check that hasn't been done, given the days already checked. A later check covers the ones before it. */
export function nextCheck(lastBredOn: string, doneDays: number[], today: string, r: BreedingRules = START_RULES): PlannedCheck | null {
  return checkPlan(lastBredOn, r).find((c) => c.recordKind !== "vaccine_note" && !doneDays.some((d) => d >= c.day - CHECK_SLACK) && dayDiff(c.on, today) <= CHECK_GIVE_UP) ?? null;
}
export const checkDone = (c: PlannedCheck, doneDays: number[]) => c.recordKind !== "vaccine_note" && doneDays.some((d) => Math.abs(d - c.day) <= CHECK_SLACK);

const CYCLE_SPREAD = 3; // days either side of the usual cycle

/** The next heat after the last one. `cycle` is the mare's own average when she has one, else the Admin number. */
export function nextHeat(lastHeatStart: string, today: string, cycle: number = START_RULES.cycleDays): { on: string; from: string; to: string; daysAway: number } {
  let on = plusDays(lastHeatStart, cycle);
  while (on < today && dayDiff(on, today) > CYCLE_SPREAD) on = plusDays(on, cycle);
  return { on, from: plusDays(on, -CYCLE_SPREAD), to: plusDays(on, CYCLE_SPREAD), daysAway: dayDiff(today, on) };
}

export function foalHeat(foaledOn: string) { return { from: plusDays(foaledOn, 7), to: plusDays(foaledOn, 12) }; }

/** Typical cycle length from logged heat start dates (null until two are logged). */
export function averageCycle(heatStarts: string[]): number | null {
  const s = heatStarts.filter(isDay).sort();
  const gaps: number[] = [];
  for (let i = 1; i < s.length; i++) { const g = dayDiff((s[i - 1] ?? ""), (s[i] ?? "")); if (g >= 14 && g <= 35) gaps.push(g); }
  return gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;
}

// ---------- Foal milestones ----------

export type Milestone = { key: string; label: string; on: string; why: string };

/** "Stands within 1 hour, nurses within 2, placenta out within 3 hours." */
export function firstHours(r: BreedingRules = START_RULES): string {
  const t = (m: number) => (m % 60 === 0 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`);
  return `Stands within ${t(r.standMinutes)}, nurses within ${t(r.nurseMinutes)}, placenta out within ${t(r.placentaMinutes)}.`;
}

/** Usual foal milestones after foaling (common guidance; follow your vet). */
export function foalMilestones(foaledOn: string, r: BreedingRules = START_RULES): Milestone[] {
  return [
    { key: "stand", label: "Standing and nursing", on: foaledOn, why: firstHours(r) },
    { key: "igg", label: "IgG test", on: plusDays(foaledOn, 1), why: "12 to 24 hours after birth: did the foal get enough first milk?" },
    { key: "vet", label: "First vet check", on: plusDays(foaledOn, 1), why: "Foal and mare checked in the first day." },
    { key: "shots", label: "First shots", on: plusDays(foaledOn, 120), why: "Usually from 4 to 6 months when the mare was vaccinated. Ask your vet." },
    { key: "wean", label: "Weaning", on: plusDays(foaledOn, 150), why: "Most foals are weaned at 4 to 6 months." },
    { key: "register", label: "Registration", on: plusDays(foaledOn, 180), why: "Registries charge less in the foal year. Check your registry's deadline." },
  ];
}

export type IggFlag = { level: "good" | "partial" | "low"; words: string };
/** IgG result in mg/dL: 800 and up is adequate, 400 to 800 partial, under 400 failure of passive transfer. */
export function iggFlag(mgDl: number): IggFlag {
  if (mgDl >= 800) return { level: "good", words: "In the usual good range (800 mg/dL or more)." };
  if (mgDl >= 400) return { level: "partial", words: "Partial transfer (400 to 800 mg/dL). Ask your vet whether the foal needs plasma." };
  return { level: "low", words: "Low (under 400 mg/dL). Call your vet today: the foal may need plasma." };
}

/** Typical share of mature body weight by age in months, for light horses (common growth guidance). */
const WEIGHT_SHARE: [number, number][] = [[0, 0.1], [1, 0.17], [2, 0.24], [3, 0.3], [4, 0.36], [6, 0.46], [9, 0.58], [12, 0.66], [18, 0.8], [24, 0.9], [36, 0.97], [48, 1]];

export function typicalWeight(ageMonths: number, matureLb: number): number {
  const m = Math.max(0, Math.min(48, ageMonths));
  for (let i = 1; i < WEIGHT_SHARE.length; i++) {
    const [m1, s1] = need(WEIGHT_SHARE[i], "weight share row");
    const [m0, s0] = need(WEIGHT_SHARE[i - 1], "weight share row");
    if (m <= m1) return Math.round(matureLb * (s0 + ((s1 - s0) * (m - m0)) / (m1 - m0)));
  }
  return matureLb;
}

export const ageMonths = (foaledOn: string, on: string) => Math.max(0, dayDiff(foaledOn, on) / 30.44);

/** How a weighing compares with the typical line: within 10% is on track. */
export function growthWords(weightLb: number, typicalLb: number): string {
  const pct = Math.round(((weightLb - typicalLb) / typicalLb) * 100);
  if (Math.abs(pct) <= 10) return "On the typical line";
  return pct > 0 ? `${pct}% above the typical line` : `${-pct}% under the typical line`;
}

// ---------- Semen quality (guidance) ----------

export type SemenCheck = { motilityPct?: number | null; concentrationMPerMl?: number | null; volumeMl?: number | null; arrivalTempF?: number | null; kind: "fresh_cooled" | "frozen" | "fresh" };
export type QualityFlag = { level: "ok" | "watch" | "low"; points: string[] };

/**
 * Plain-words quality flag against common guidance (not a lab standard): cooled semen is usually wanted at
 * 30% progressive motility or more on arrival and about 35 to 46 F (2 to 8 C) in the box; frozen after thaw
 * about 30% or more; a breeding dose is often about 500 million progressively motile sperm (cooled).
 */
export function semenQuality(c: SemenCheck): QualityFlag {
  const points: string[] = [];
  let level: QualityFlag["level"] = "ok";
  const worse = (l: QualityFlag["level"]) => { if (l === "low" || (l === "watch" && level === "ok")) level = l; };
  const mot = c.motilityPct;
  if (mot != null) {
    const floor = 30;
    if (mot < floor - 10) { worse("low"); points.push(`Motility ${mot}% is well under the usual ${floor}% or more.`); }
    else if (mot < floor) { worse("watch"); points.push(`Motility ${mot}% is a bit under the usual ${floor}% or more.`); }
    else points.push(`Motility ${mot}% meets the usual ${floor}% or more.`);
  }
  const t = c.arrivalTempF;
  if (t != null && c.kind === "fresh_cooled") {
    if (t > 50) { worse("low"); points.push(`Arrived at ${t} °F: warmer than the usual 35 to 46 °F.`); }
    else if (t > 46 || t < 33) { worse("watch"); points.push(`Arrived at ${t} °F: outside the usual 35 to 46 °F.`); }
    else points.push(`Arrived at ${t} °F, inside the usual 35 to 46 °F.`);
  }
  if (mot != null && c.concentrationMPerMl != null && c.volumeMl != null) {
    const pms = Math.round((c.concentrationMPerMl * c.volumeMl * mot) / 100);
    if (c.kind === "fresh_cooled" && pms < 500) { worse("watch"); points.push(`About ${pms.toLocaleString("en-US")} million moving forward: under the usual 500 million dose.`); }
    else points.push(`About ${pms.toLocaleString("en-US")} million moving forward in all.`);
  }
  if (!points.length) points.push("Add motility, concentration or arrival temperature to get a quality note.");
  return { level, points };
}
