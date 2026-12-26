import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { Checked, GivenAt, OnNow } from "../domain/drug-check";

const ROWS = 200, RECENT_MS = 172_800_000;

/** The medicines a horse is on: a plan with days left, or a dose in the last two days. */
export async function onNow(animalId: string, today: string): Promise<Checked<OnNow>> {
  const sb = await supabaseServer();
  const [plans, given] = await Promise.all([
    loadRows<{ drug: string }>(sb.from("medication_plans").select("drug").eq("animal_id", animalId).or(`ends_on.is.null,ends_on.gte.${today}`).limit(ROWS)), givenLately(animalId),
  ]);
  const rows = [...plans.rows.map((p) => ({ drug: p.drug, since: "on a plan that isn't finished" })), ...given.rows.map((g) => ({ drug: g.drug, since: "given in the last two days" }))];
  return { rows, failed: plans.state !== "ok" || given.failed };
}

/** Every dose written down for a horse in the last two days, newest first. */
export async function givenLately(animalId: string): Promise<Checked<GivenAt>> {
  const sb = await supabaseServer(), from = new Date(Date.now() - RECENT_MS).toISOString();
  const read = await loadRows<{ title: string | null; details: Record<string, unknown> | null; created_at: string }>(sb.from("care_records").select("title,details,created_at")
    .eq("animal_id", animalId).eq("kind", "medication_dose").gte("occurred_on", from.slice(0, "yyyy-mm-dd".length)).order("created_at", { ascending: false }).limit(ROWS));
  const text = (v: unknown) => (typeof v === "string" && v ? v : null);
  const rows = read.rows.map((r) => ({ drug: text(r.details?.drug) ?? text(r.details?.product) ?? r.title ?? "", at: text(r.details?.given_at) ?? r.created_at, by: text(r.details?.given_by) }))
    .filter((g) => g.drug && g.at >= from);
  return { rows, failed: read.state !== "ok" };
}

/** Ties the steps of one course together and writes down how many doses are on hand. */
export async function markCourse(planId: string, set: { course_id?: string; stage?: number; supply_doses?: number | null }): Promise<boolean> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("medication_plans").update(set).eq("id", planId).select("id");
  if (error) console.error("markCourse", error.message);
  return !error && Boolean(data?.length);
}
