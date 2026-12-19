import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { addCalendarItem } from "./calendar";

export * from "./ride-safety";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import type { Gaits, GoalKind, Route, Units } from "@/lib/ride-core";

// Riding and training data. Tables (horsegpt schema, row security on):
//   training_logs   one ride, session, fitness workout or rest day (rider_id = me)
//   rider_goals     my goals; progress is worked out from training_logs
//   training_plans  a weekly plan: items [{ day: 0 (Monday) .. 6 (Sunday), exercise, minutes, note }]
// Safety check-ins live in the lockbox and are reached only through safety_* functions.

export type TrainingLog = {
  id: string; animal_id: string | null; kind: string; on_date: string; minutes: number | null; what: string | null;
  how_it_went: number | null; notes: string | null; run_time_ms: number | null; distance_m: number | null;
  avg_speed_mps: number | null; max_speed_mps: number | null; gps_accuracy_m: number | null; gaits: Gaits | null;
  source: string; created_at: string; rider_id: string;
  riding_for: string | null; rate_cents: number | null; rate_per: string | null; billable: boolean;
};
export type TrainingLogFull = TrainingLog & { route: Route | null };

const LOG_COLS = "id,animal_id,kind,on_date,minutes,what,how_it_went,notes,run_time_ms,distance_m,avg_speed_mps,max_speed_mps,gps_accuracy_m,gaits,source,created_at,rider_id,riding_for,rate_cents,rate_per,billable";
const num = (v: unknown) => (v == null ? null : Number(v));
const toLog = (r: TrainingLog): TrainingLog => ({
  ...r, distance_m: num(r.distance_m), avg_speed_mps: num(r.avg_speed_mps), max_speed_mps: num(r.max_speed_mps), gps_accuracy_m: num(r.gps_accuracy_m),
});

/** My sessions, newest first. */
export async function listLogs(opts: { horseId?: string | null; from?: string; gpsOnly?: boolean; limit?: number } = {}): Promise<Loaded<TrainingLog>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  let q = sb.from("training_logs").select(LOG_COLS).eq("rider_id", userId);
  if (opts.horseId) q = q.eq("animal_id", opts.horseId);
  if (opts.from) q = q.gte("on_date", opts.from);
  if (opts.gpsOnly) q = q.eq("source", "gps");
  const { data, error } = await q.order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(Math.min(opts.limit ?? 200, 2000));
  const out = loaded((data ?? []) as TrainingLog[], error, "listLogs");
  return { rows: out.rows.map(toLog), failed: out.failed };
}

/** GPS rides with their routes, for the routes page. */
export async function listRoutes(limit = 50): Promise<Loaded<TrainingLogFull>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("training_logs").select(`${LOG_COLS},route`).eq("rider_id", userId).not("route", "is", null)
    .order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  const out = loaded((data ?? []) as TrainingLogFull[], error, "listRoutes");
  return { rows: out.rows.map((r) => ({ ...toLog(r), route: r.route })), failed: out.failed };
}

export async function getLog(id: string): Promise<TrainingLogFull | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("training_logs").select(`${LOG_COLS},route`).eq("id", id).maybeSingle();
  if (error || !data) return null;
  const r = data as TrainingLogFull;
  return { ...toLog(r), route: r.route };
}

export type NewLog = {
  animalId: string | null; kind: string; onDate: string; minutes: number | null; what: string | null; howItWent: number | null;
  notes: string | null; source?: "manual" | "gps"; distanceM?: number | null; avgMps?: number | null; maxMps?: number | null;
  accuracyM?: number | null; gaits?: Gaits | null; route?: Route | null; clientRef?: string | null; runTimeMs?: number | null;
  ridingFor?: string | null; rateCents?: number | null; ratePer?: "ride" | "hour" | null; billable?: boolean;
};
export type Billing = Pick<NewLog, "ridingFor" | "rateCents" | "ratePer" | "billable">;

export async function addLog(l: NewLog): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const row = {
    rider_id: userId, animal_id: l.animalId, kind: l.kind, on_date: l.onDate, minutes: l.minutes, what: l.what, how_it_went: l.howItWent,
    notes: l.notes, source: l.source ?? "manual", distance_m: l.distanceM ?? null, avg_speed_mps: l.avgMps ?? null, max_speed_mps: l.maxMps ?? null,
    gps_accuracy_m: l.accuracyM ?? null, gaits: l.gaits ?? null, route: l.route ?? null, client_ref: l.clientRef ?? null, run_time_ms: l.runTimeMs ?? null,
    riding_for: l.ridingFor ?? null, rate_cents: l.rateCents ?? null, rate_per: l.ratePer ?? null, billable: l.billable ?? false,
  };
  const { data, error } = await sb.from("training_logs").insert(row).select("id").single();
  if (error?.code === "23505" && l.clientRef) {
    // Sent twice (weak signal, a retry): the first one saved. Hand back that one.
    const { data: again } = await sb.from("training_logs").select("id").eq("client_ref", l.clientRef).maybeSingle();
    if (again) return { ok: true, id: (again as { id: string }).id };
  }
  if (error || !data) return savedError(error, "addLog");
  return { ok: true, id: (data as { id: string }).id };
}

export async function updateLog(id: string, l: Pick<NewLog, "animalId" | "kind" | "onDate" | "minutes" | "what" | "howItWent" | "notes"> & Billing): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_logs").update({
    animal_id: l.animalId, kind: l.kind, on_date: l.onDate, minutes: l.minutes, what: l.what, how_it_went: l.howItWent, notes: l.notes,
    riding_for: l.ridingFor ?? null, rate_cents: l.rateCents ?? null, rate_per: l.ratePer ?? null, billable: l.billable ?? false,
  }).eq("id", id).eq("rider_id", userId).select("id");
  if (error) return savedError(error, "updateLog");
  if (!data?.length) return { ok: false, error: "That session isn't yours to change, or it was deleted." };
  return { ok: true, id };
}

export async function deleteLog(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("training_logs").delete().eq("id", id).eq("rider_id", userId).select("id");
  if (error) return savedError(error, "deleteLog");
  if (!data?.length) return { ok: false, error: "That session was already deleted." };
  return { ok: true, id };
}

// ---- weekly summary (database function, row security applies) ------------------
export type WeekRow = { week: string; sessions: number; minutes: number; distance_m: number; best_run_ms: number | null; avg_how: number | null };
export async function weeklySummary(horseId: string | null, from: string, to: string): Promise<Loaded<WeekRow>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("training_summary", { p_animal: horseId, p_from: from, p_to: to });
  const out = loaded((data ?? []) as WeekRow[], error, "training_summary");
  return {
    rows: out.rows.map((r) => ({ ...r, distance_m: Number(r.distance_m ?? 0), avg_how: num(r.avg_how), best_run_ms: num(r.best_run_ms) })),
    failed: out.failed,
  };
}

// ---- units (the member's setting) -------------------------------------------------
export const getUnits = cache(async (): Promise<Units> => {
  const { sb, userId } = await db();
  if (!userId) return "us";
  const { data } = await sb.rpc("settings_get");
  const u = (Array.isArray(data) ? data[0] : data) as { units?: string } | null;
  return u?.units === "metric" ? "metric" : "us";
});

// ---- goals ----------------------------------------------------------------------
export type Goal = {
  id: string; animal_id: string | null; kind: GoalKind; title: string; target: number | null; starts_on: string;
  ends_on: string | null; done_at: string | null; created_at: string;
};
export async function listGoals(): Promise<Loaded<Goal>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("rider_goals").select("id,animal_id,kind,title,target,starts_on,ends_on,done_at,created_at")
    .eq("user_id", userId).order("done_at", { ascending: true, nullsFirst: true }).order("created_at", { ascending: false }).limit(200);
  const out = loaded((data ?? []) as Goal[], error, "listGoals");
  return { rows: out.rows.map((g) => ({ ...g, target: num(g.target) })), failed: out.failed };
}
export async function addGoal(g: { animalId: string | null; kind: GoalKind; title: string; target: number | null; startsOn: string; endsOn: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("rider_goals").insert({
    user_id: userId, animal_id: g.animalId, kind: g.kind, title: g.title, target: g.target, starts_on: g.startsOn, ends_on: g.endsOn,
  }).select("id").single();
  if (error || !data) return savedError(error, "addGoal");
  return { ok: true, id: (data as { id: string }).id };
}
export async function setGoalDone(id: string, done: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("rider_goals").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "setGoalDone");
  return { ok: true, id };
}
export async function deleteGoal(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("rider_goals").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deleteGoal");
  return { ok: true, id };
}

// ---- training plans ---------------------------------------------------------------
export type PlanItem = { day: number; exercise: string; minutes: number; note?: string };
export type Plan = {
  id: string; animal_id: string | null; title: string; goal: string | null; starts_on: string; weeks: number; items: PlanItem[];
  active: boolean; created_at: string; user_id: string;
};
const PLAN_COLS = "id,animal_id,title,goal,starts_on,weeks,items,active,created_at,user_id";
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
export async function addPlan(p: { animalId: string | null; title: string; goal: string | null; startsOn: string; weeks: number; items: PlanItem[] }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_plans").insert({
    user_id: userId, animal_id: p.animalId, title: p.title, goal: p.goal, starts_on: p.startsOn, weeks: p.weeks, items: p.items,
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

