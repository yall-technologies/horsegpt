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

/** Mares carry about 340 days; most foal between 320 and 370 days. */
export const GESTATION = { typical: 340, early: 320, late: 370 } as const;

/** The last breeding (or ovulation) date of a list of bred dates. */
export function lastBred(dates: (string | null | undefined)[]): string | null {
  const ok = dates.filter(isDay).sort();
  return ok.length ? (ok[ok.length - 1] ?? "") : null;
}

export type Due = { due: string; early: string; late: string; foalWatch: string };

/** Due date and normal range from the last breeding date. Foal watch starts at the early end (day 320). */
export function dueFrom(lastBredOn: string): Due {
  return {
    due: plusDays(lastBredOn, GESTATION.typical),
    early: plusDays(lastBredOn, GESTATION.early),
    late: plusDays(lastBredOn, GESTATION.late),
    foalWatch: plusDays(lastBredOn, GESTATION.early),
  };
}

export type Countdown = {
  daysToDue: number;         // negative once past the due date
  daysPregnant: number;
  phase: "early" | "middle" | "late" | "foal_watch" | "overdue" | "past_range";
  words: string;             // "212 days to go", "Due today", "6 days past the due date"
};

/** Plain-words countdown to the due date for a mare bred on lastBredOn, as of today. */
export function countdown(lastBredOn: string, today: string): Countdown {
  const d = dueFrom(lastBredOn);
  const daysToDue = dayDiff(today, d.due);
  const daysPregnant = dayDiff(lastBredOn, today);
  const phase: Countdown["phase"] = today > d.late ? "past_range" : daysToDue < 0 ? "overdue" : today >= d.foalWatch ? "foal_watch"
    : daysPregnant >= 230 ? "late" : daysPregnant >= 110 ? "middle" : "early";
  const words = daysToDue > 1 ? `${daysToDue} days to go` : daysToDue === 1 ? "Due tomorrow" : daysToDue === 0 ? "Due today"
    : `${-daysToDue} day${daysToDue === -1 ? "" : "s"} past the due date`;
  return { daysToDue, daysPregnant, phase, words };
}

export const PHASE_WORDS: Record<Countdown["phase"], string> = {
  early: "Early pregnancy",
  middle: "Mid pregnancy",
  late: "Last trimester",
  foal_watch: "Foal watch",
  overdue: "Past the due date (still normal up to day 370)",
  past_range: "Past day 370: call your vet",
};

export type PlannedCheck = { key: string; day: number; on: string; label: string; why: string; recordKind: "ultrasound" | "pregnancy_check" | "vaccine_note" };

/**
 * The usual check plan after a breeding (common guidance; the member's vet may use another plan):
 * 14 to 16 days first ultrasound (pregnant? twins?), about 30 days heartbeat, about 60 days confirm,
 * rhino (EHV-1) shots at 5, 7 and 9 months, pre-foaling shots 4 to 6 weeks before the due date.
 */
export function checkPlan(lastBredOn: string): PlannedCheck[] {
  const due = dueFrom(lastBredOn).due;
  return [
    { key: "d14", day: 14, on: plusDays(lastBredOn, 14), label: "14-day ultrasound", why: "Is she in foal? Twins are easiest to fix now.", recordKind: "ultrasound" },
    { key: "d30", day: 30, on: plusDays(lastBredOn, 30), label: "30-day check (heartbeat)", why: "Heartbeat seen; early loss is most common before this.", recordKind: "pregnancy_check" },
    { key: "d60", day: 60, on: plusDays(lastBredOn, 60), label: "60-day check", why: "Confirms the pregnancy is holding.", recordKind: "pregnancy_check" },
    { key: "m5", day: 150, on: plusDays(lastBredOn, 150), label: "Rhino (EHV-1) shot, month 5", why: "Usual pregnant-mare shot. Ask your vet.", recordKind: "vaccine_note" },
    { key: "m7", day: 210, on: plusDays(lastBredOn, 210), label: "Rhino (EHV-1) shot, month 7", why: "Usual pregnant-mare shot. Ask your vet.", recordKind: "vaccine_note" },
    { key: "m9", day: 270, on: plusDays(lastBredOn, 270), label: "Rhino (EHV-1) shot, month 9", why: "Usual pregnant-mare shot. Ask your vet.", recordKind: "vaccine_note" },
    { key: "pre", day: GESTATION.typical - 35, on: plusDays(due, -35), label: "Pre-foaling shots", why: "4 to 6 weeks before foaling, so the foal gets protection from the first milk.", recordKind: "vaccine_note" },
  ];
}

/** The next planned check that hasn't been done, given the days already checked (by day number, within 5 days). */
export function nextCheck(lastBredOn: string, doneDays: number[], today: string): PlannedCheck | null {
  const plan = checkPlan(lastBredOn).filter((c) => c.recordKind !== "vaccine_note");
  for (const c of plan) {
    if (doneDays.some((d) => Math.abs(d - c.day) <= 7)) continue;
    if (dayDiff(c.on, today) > 21) continue; // long past and never logged: don't nag
    return c;
  }
  return null;
}

/** Heat cycles: about every 21 days (18 to 24), heat lasts 4 to 7 days. Foal heat 7 to 12 days after foaling. */
export const CYCLE = { days: 21, min: 18, max: 24, heatDays: 5 } as const;

export function nextHeat(lastHeatStart: string, today: string): { on: string; from: string; to: string; daysAway: number } {
  let on = plusDays(lastHeatStart, CYCLE.days);
  while (on < today && dayDiff(on, today) > CYCLE.max - CYCLE.days) on = plusDays(on, CYCLE.days);
  return { on, from: plusDays(on, CYCLE.min - CYCLE.days), to: plusDays(on, CYCLE.max - CYCLE.days), daysAway: dayDiff(today, on) };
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

/** Usual foal milestones after foaling (common guidance; follow your vet). */
export function foalMilestones(foaledOn: string): Milestone[] {
  return [
    { key: "stand", label: "Standing and nursing", on: foaledOn, why: "Stands within 1 hour, nurses within 2, placenta out within 3." },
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
