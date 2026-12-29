import "server-only";
import type { Plan } from "@/lib/data/health";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

export type CoursePlan = Plan & { courseId: string | null; stage: number | null; onHand: number | null };
type Row = {
  id: string; animal_id: string; drug: string; dose: number | string | null; dose_unit: string | null; route: string | null; every_hours: number; dose_count: number | null; starts_at: string; ends_on: string | null;
  calendar_event_id: string | null; notes: string | null; course_id: string | null; stage: number | null; supply_doses: number | null;
};
const COLUMNS = "id,animal_id,drug,dose,dose_unit,route,every_hours,dose_count,starts_at,ends_on,calendar_event_id,notes,course_id,stage,supply_doses", MOST = 300;

/** Medicine plans for one horse, or for every horse, the newest first. */
export async function readPlans(horseId: string | null): Promise<Loaded<CoursePlan>> {
  const sb = await supabaseServer();
  const all = sb.from("medication_plans").select(COLUMNS).order("starts_at", { ascending: false }).limit(MOST);
  const r = await loadRows<Row>(horseId ? all.eq("animal_id", horseId) : all);
  return { state: r.state, rows: r.rows.map((p) => ({
    id: p.id, animalId: p.animal_id, drug: p.drug, dose: p.dose == null ? null : Number(p.dose), doseUnit: p.dose_unit, route: p.route, everyHours: p.every_hours, doseCount: p.dose_count,
    startsAt: p.starts_at, endsOn: p.ends_on, eventId: p.calendar_event_id, notes: p.notes, courseId: p.course_id, stage: p.stage, onHand: p.supply_doses })) };
}
