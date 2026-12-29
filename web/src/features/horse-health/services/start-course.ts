import "server-only";
import { randomUUID } from "node:crypto";
import { zonedToUtc } from "@/lib/care-dates";
import { createPlan, deletePlan } from "@/lib/data/health";
import type { Saved } from "@core/data/db";
import { markCourse } from "../data/medicine";
import { stageStarts, type Slot, type Stage } from "../domain/stages";

export type Course = { drug: string; unit: string | null; route: string | null; notes: string | null; remindMinutes: number | null; first: Slot; stages: Stage[]; onHand: number | null };

/** Starts one horse's course: a plan for each stage, the next beginning when the last one ends. All of it, or none. */
export async function startCourse(animalId: string, c: Course, tz: string): Promise<Saved> {
  const starts = stageStarts(c.first, c.stages), course = randomUUID(), made: string[] = [];
  for (const [i, s] of c.stages.entries()) {
    const at = starts[i] ?? c.first;
    const plan = await createPlan({ animalId, drug: c.drug, startsAt: zonedToUtc(at.date, at.time, tz), doses: s.doses, everyHours: s.everyHours, dose: s.dose, doseUnit: c.unit, route: c.route, notes: c.notes, remindMinutes: c.remindMinutes });
    const marked = plan.ok && ((c.stages.length === 1 && c.onHand == null) || (await markCourse(plan.id, { ...(c.stages.length > 1 ? { course_id: course, stage: i + 1 } : {}), ...(i === 0 ? { supply_doses: c.onHand } : {}) })));
    if (plan.ok) made.push(plan.id);
    if (!plan.ok || !marked) {
      let undone = true;
      for (const id of made) undone = (await deletePlan(id)).ok && undone;
      if (!undone) return { ok: false, error: "Only part of this saved. Check this horse's medicine plans and take off what you don't want." };
      return plan.ok ? { ok: false, error: "That didn't save. Check your signal and try again." } : plan;
    }
  }
  return { ok: true, id: made[0] ?? "" };
}
