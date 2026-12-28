import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { addCalendarItem } from "@/lib/data/calendar";
import { cleanItems, type PlanItem } from "../domain/plan-items";

// A weekly plan (table training_plans): items [{ day: 0 (Monday) .. 6 (Sunday), exercise, minutes, note }]

export type { PlanItem };
export type Plan = {
  id: string; animal_id: string | null; title: string; goal: string | null; starts_on: string; weeks: number; items: PlanItem[];
  active: boolean; created_at: string; user_id: string; subject: "horse" | "rider"; is_public: boolean; about: string | null;
};
const PLAN_COLS = "id,animal_id,title,goal,starts_on,weeks,items,active,created_at,user_id,subject,is_public,about";
export async function listPlans(): Promise<Loaded<Plan>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("training_plans").select(PLAN_COLS).eq("user_id", userId)
    .order("active", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  return loaded((data ?? []) as Plan[], error, "listPlans");
}
export async function getPlan(id: string): Promise<Plan | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("training_plans").select(PLAN_COLS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return data as Plan;
}
/** source "ai": the chat's plan tool, whose days run 1 to 7. */
export async function addPlan(p: { animalId: string | null; title: string; goal: string | null; startsOn: string; weeks: number; items: PlanItem[]; subject?: "horse" | "rider"; source?: "app" | "ai" }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const items = cleanItems(p.items, p.source ?? "app");
  if (!items.length) return { ok: false, error: "Add at least one exercise to a day." };
  const subject = p.subject ?? "horse";
  const { data, error } = await sb.from("training_plans").insert({
    user_id: userId, animal_id: subject === "rider" ? null : p.animalId, title: p.title, goal: p.goal, starts_on: p.startsOn, weeks: p.weeks, items, subject,
  }).select("id").single();
  if (error || !data) return savedError(error, "addPlan");
  return { ok: true, id: (data as { id: string }).id };
}
export async function setPlanActive(id: string, active: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("training_plans").update({ active }).eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "setPlanActive");
  return { ok: true, id };
}
export async function deletePlan(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("training_plans").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deletePlan");
  return { ok: true, id };
}

/**
 * Puts one weekly repeating calendar entry per plan item. Uses the shared addCalendarItem first; where the
 * database has the newer calendar_events table instead of calendar_items, it writes there directly
 * (same fields: training area, weekly, as many weeks as the plan).
 */
export async function planToCalendar(plan: Plan, entries: { title: string; firstDate: string; startsAt: string }[], tz: string): Promise<Saved<number>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  let n = 0;
  for (const e of entries) {
    const shared = await addCalendarItem({
      animalId: plan.animal_id, area: "training", kind: "training", title: e.title, startsAt: e.startsAt, allDay: true,
      notes: `From your plan: ${plan.title}`, repeatRule: `FREQ=WEEKLY;INTERVAL=1;COUNT=${plan.weeks}`, sourceKind: "training_plans", sourceId: plan.id,
    });
    if (shared.ok) { n++; continue; }
    const { error } = await sb.from("calendar_events").insert({
      created_by: userId, animal_id: plan.animal_id, area_code: "training", kind: "training", title: e.title,
      notes: `From your plan: ${plan.title}`, starts_at: e.startsAt, all_day: true, tz,
      repeat_freq: "weekly", repeat_interval: 1, repeat_count: plan.weeks, source_table: "training_plans", source_id: plan.id,
      visibility: "shared",
    });
    if (error) return savedError(error, "planToCalendar");
    n++;
  }
  return { ok: true, id: n };
}

/** How many calendar entries this plan already has (so the button can say it's done). */
export async function planCalendarCount(planId: string): Promise<number> {
  const { sb, userId } = await db();
  if (!userId) return 0;
  const { count, error } = await sb.from("calendar_events").select("id", { count: "exact", head: true })
    .eq("source_table", "training_plans").eq("source_id", planId).eq("status", "open");
  return error ? 0 : count ?? 0;
}
