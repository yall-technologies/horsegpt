import { need } from "../src/core/data/need.ts";
// Medicine dose schedules: when each dose is due, which are missed, and what is next. Pure functions, unit-tested in
// tests/unit/med-schedule.test.mjs. The database keeps the real calendar (medication_plan_create); these helpers
// preview a plan before it is saved and read the saved doses back.

export type DoseStatus = "open" | "done" | "skipped";
export type DoseLike = { originalAt: string; occursAt: string; status: DoseStatus; no: number };

const HOUR = 3_600_000;

/** The time of each dose, as ISO strings: first dose, then every N hours. */
export function doseTimes(startsAtIso: string, everyHours: number, count: number): string[] {
  const t0 = Date.parse(startsAtIso);
  if (!Number.isFinite(t0) || !(everyHours >= 1) || !(count >= 1)) return [];
  const n = Math.min(Math.floor(count), 1000);
  return Array.from({ length: n }, (_, i) => new Date(t0 + i * everyHours * HOUR).toISOString());
}

/** How late a dose may be before it counts as missed: a quarter of the gap between doses, at least 1 hour, at most 6. */
export function graceHours(everyHours: number): number {
  return Math.max(1, Math.min(6, everyHours / 4));
}

/** An open dose whose time (plus grace) has passed. */
export function isMissed(d: Pick<DoseLike, "occursAt" | "status">, now: Date | number, everyHours: number): boolean {
  if (d.status !== "open") return false;
  return Date.parse(d.occursAt) + graceHours(everyHours) * HOUR < +now;
}

export type PlanSummary = {
  total: number; given: number; skipped: number; missed: number; open: number;
  next: DoseLike[]; nextMissed: DoseLike | null; lastGivenAt: string | null; finished: boolean; endsAt: string | null;
};

/** Counts and the next doses of one plan. `nextCount` is how many upcoming doses to list ("next 3 doses at ..."). */
export function summarizePlan(doses: DoseLike[], everyHours: number, now: Date | number, nextCount = 3): PlanSummary {
  const sorted = [...doses].sort((a, b) => a.occursAt.localeCompare(b.occursAt));
  const given = sorted.filter((d) => d.status === "done");
  const missed = sorted.filter((d) => isMissed(d, now, everyHours));
  const upcoming = sorted.filter((d) => d.status === "open" && !isMissed(d, now, everyHours));
  const open = sorted.filter((d) => d.status === "open").length;
  return {
    total: sorted.length, given: given.length, skipped: sorted.filter((d) => d.status === "skipped").length, missed: missed.length, open,
    next: upcoming.slice(0, Math.max(0, nextCount)), nextMissed: missed[0] ?? null,
    lastGivenAt: given.length ? need(given[given.length - 1], "given[given.length - 1]").occursAt : null,
    finished: sorted.length > 0 && open === 0, endsAt: sorted.length ? need(sorted[sorted.length - 1], "sorted[sorted.length - 1]").occursAt : null,
  };
}

/** "Every 4 days", "twice a day", "every 8 hours". */
export function everyWords(everyHours: number): string {
  if (everyHours === 24) return "once a day";
  if (everyHours === 12) return "twice a day";
  if (everyHours % 24 === 0) return `every ${everyHours / 24} days`;
  return `every ${everyHours} hours`;
}

/** The details saved on the care record of a dose that was given. */
export function doseRecordDetails(p: { planId: string; doseNo: number; drug: string; dose: number | null; unit: string | null; givenBy: string | null; givenAt: string; note?: string | null }) {
  const d: Record<string, unknown> = { plan_id: p.planId, dose_no: p.doseNo, drug: p.drug, given_at: p.givenAt };
  if (p.dose != null) d.dose = p.dose;
  if (p.unit) d.unit = p.unit;
  if (p.givenBy) d.given_by = p.givenBy;
  if (p.note) d.note = p.note.slice(0, 500);
  return d;
}
