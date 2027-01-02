import { addDays, daysBetween } from "../../../../lib/care-dates.ts";
import { toFootLog } from "../../../../lib/foot-log.ts";
import { toSavedCheck } from "../../../../lib/laminitis.ts";
import { footNotesLately, vetNowLately } from "../../../../lib/vet-now.ts";
import { ageGroupFor, toReading, type VitalRanges } from "../../../../lib/vitals.ts";

// Which horses a saved check says to call the vet for, by the same rules their own pages use. Pure, unit-tested in tests/unit/horse-health-vet-calls.test.mjs.
export type CheckRow = { id: string; animal_id: string; kind: string; occurred_on: string; details: Record<string, unknown> | null; created_at: string };
export type VetCall = { key: string; horseId: string; what: "vitals" | "laminitis" | "feet"; on: string };
/** A danger saved this many days ago still needs the member. The pages look back the same number of days before the newest check, so the read goes back twice as far. */
const COUNTS_DAYS = 7, YEAR = "yyyy".length;
export const readFrom = (today: string) => addDays(addDays(today, -COUNTS_DAYS), -COUNTS_DAYS);
const newest = (days: string[]) => [...days].sort().pop() ?? "";

/** Give the rows newest first. */
export function vetCalls(horses: { id: string; foalYear: number | null }[], rows: CheckRow[], today: string, ranges: VitalRanges): VetCall[] {
  return horses.flatMap((h) => {
    const mine = rows.filter((r) => r.animal_id === h.id), out: VetCall[] = [];
    const add = (what: VetCall["what"], on: string) => { if (on && daysBetween(on, today) <= COUNTS_DAYS) out.push({ key: `${what}-${h.id}`, horseId: h.id, what, on }); };
    const readings = mine.filter((r) => r.kind === "measurement").flatMap((r) => toReading(r.id, r.occurred_on, r.details, r.created_at) ?? []);
    const now = vetNowLately(readings, ageGroupFor(h.foalYear, Number(today.slice(0, YEAR))), today, ranges);
    if (now && (now.level === "call" || now.level === "emergency")) add("vitals", newest(now.days.map((d) => d.date)));
    // A check on a later day answers for the ones before it. On one day the worst one counts.
    const checks = mine.filter((r) => r.kind === "lameness_check").flatMap((r) => { const c = toSavedCheck(r.details); return c ? [{ on: r.occurred_on, level: c.level }] : []; });
    const last = newest(checks.map((c) => c.on));
    if (checks.some((c) => c.on === last && (c.level === "now" || c.level === "high"))) add("laminitis", last);
    const feet = mine.filter((r) => r.kind === "digital_pulse").flatMap((r) => { const f = toFootLog(r.details); return f ? [{ date: r.occurred_on, feet: f }] : []; });
    add("feet", newest(footNotesLately(feet).filter((d) => d.notes.some((n) => n.level === "call")).map((d) => d.date)));
    return out;
  });
}
