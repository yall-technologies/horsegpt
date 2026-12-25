import "server-only";
import { doseRecordDetails } from "@/lib/med-schedule";
import type { DoubleDose } from "@/lib/double-dose-words";
import { db, savedError, type Saved } from "@core/data/db";
import { createPlan, type NewPlan, type Plan } from "./health";
import { takeDoseFromStock } from "./inventory";
import { loadRows, type Loaded } from "@core/data/safe";

// Medicine across the whole barn, and giving a dose.
//   medication_plans (all my horses), calendar_complete(p_event, p_occurs_at, 'done', p_note => note, p_details => details) writes the
//   care record kind medication_dose (area health) with details {plan_id, dose_no, drug, dose, unit, given_by, given_at, note}.
//   The record also feeds the competition clearance list (last given per drug) and takes the dose out of matching stock.

export async function listAllPlans(): Promise<Loaded<Plan>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  type R = { id: string; animal_id: string; drug: string; dose: number | string | null; dose_unit: string | null; route: string | null; every_hours: number; dose_count: number | null; starts_at: string; ends_on: string | null; calendar_event_id: string | null; notes: string | null };
  const r = await loadRows<R>(sb.from("medication_plans").select("id,animal_id,drug,dose,dose_unit,route,every_hours,dose_count,starts_at,ends_on,calendar_event_id,notes").order("starts_at", { ascending: false }).limit(300));
  return { state: r.state, rows: r.rows.map((p) => ({ id: p.id, animalId: p.animal_id, drug: p.drug, dose: p.dose == null ? null : Number(p.dose), doseUnit: p.dose_unit, route: p.route,
    everyHours: p.every_hours, doseCount: p.dose_count, startsAt: p.starts_at, endsOn: p.ends_on, eventId: p.calendar_event_id, notes: p.notes })) };
}

export async function myName(): Promise<string | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const r = await loadRows<{ display_name: string }>(sb.rpc("member_card", { p_user: userId }));
  return r.rows[0]?.display_name ?? null;
}

/** One plan for several horses at once. Returns how many saved and the first error. */
export async function createPlansForHorses(horseIds: string[], base: Omit<NewPlan, "animalId">): Promise<{ saved: string[]; failed: { id: string; error: string }[] }> {
  const saved: string[] = [], failed: { id: string; error: string }[] = [];
  for (const id of horseIds) {
    const r = await createPlan({ ...base, animalId: id });
    if (r.ok) saved.push(id); else failed.push({ id, error: r.error });
  }
  return { saved, failed };
}

export type GiveIn = {
  eventId: string; originalAt: string; planId: string; doseNo: number; drug: string; dose: number | null; unit: string | null;
  givenBy: string | null; givenAtIso: string; note: string | null; takeFromStock: boolean; clientRef?: string;
};

/** Tick one dose as given: who, when and a note go on the care record; matching stock goes down. */
export async function giveDose(g: GiveIn): Promise<Saved<{ stock: string | null; double: DoubleDose | null }>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const details = doseRecordDetails({ planId: g.planId, doseNo: g.doseNo, drug: g.drug, dose: g.dose, unit: g.unit, givenBy: g.givenBy, givenAt: g.givenAtIso, note: g.note });
  const { data, error } = await sb.rpc("calendar_complete", { p_event: g.eventId, p_occurs_at: g.originalAt, p_action: "done", p_note: g.note, p_details: details, p_client_ref: g.clientRef });
  if (error) return savedError(error, "giveDose");
  // A dose that was already ticked answers "done" again without a second record: do not take stock twice.
  const saved = data as { record_id?: string | null; double?: DoubleDose | null } | null;
  const rec = saved?.record_id;
  let stock: string | null = null;
  if (g.takeFromStock && rec) {
    const t = await takeDoseFromStock(g.drug, { amount: g.dose, unit: g.unit });
    stock = t?.words ?? null;
  }
  return { ok: true, id: { stock, double: saved?.double ?? null } };
}

export type GivenRecord = { horseId: string; on: string; drug: string };
/** Medicine given in the last `days` days (every medication_dose record), for the competition clearance list. */
export async function recentGiven(days = 120): Promise<Loaded<GivenRecord>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const r = await loadRows<{ animal_id: string; occurred_on: string; title: string | null; details: Record<string, unknown> | null }>(
    sb.from("care_records").select("animal_id,occurred_on,title,details").eq("area_code", "health").eq("kind", "medication_dose").gte("occurred_on", from).order("occurred_on", { ascending: false }).limit(2000));
  return { state: r.state, rows: r.rows.map((x) => ({ horseId: x.animal_id, on: x.occurred_on,
    drug: String(x.details?.drug ?? x.details?.product ?? x.title ?? "") })).filter((x) => x.drug) };
}

export type GivenDose = { planId: string; doseNo: number; by: string | null; at: string | null; note: string | null };
/** Who gave each dose of these plans, from the care records. */
export async function givenDoses(horseIds: string[]): Promise<Map<string, GivenDose>> {
  const { sb, userId } = await db();
  const out = new Map<string, GivenDose>();
  if (!userId || !horseIds.length) return out;
  const r = await loadRows<{ details: Record<string, unknown> | null }>(
    sb.from("care_records").select("details").in("animal_id", horseIds).eq("kind", "medication_dose").order("occurred_on", { ascending: false }).limit(3000));
  for (const x of r.rows) {
    const d = x.details ?? {};
    if (typeof d.plan_id !== "string" || typeof d.dose_no !== "number") continue;
    const key = `${d.plan_id}:${d.dose_no}`, by = typeof d.given_by === "string" ? d.given_by : null, other = out.get(key)?.by;
    // Two people gave this dose: name both.
    out.set(key, { planId: d.plan_id, doseNo: d.dose_no, by: other && by && other !== by ? `${by} and ${other}` : by ?? other ?? null, at: typeof d.given_at === "string" ? d.given_at : null, note: typeof d.note === "string" ? d.note : null });
  }
  return out;
}
