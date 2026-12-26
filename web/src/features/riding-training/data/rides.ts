import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import type { Gaits, Route } from "../domain/ride-core";

const MAX_LOG_ROWS = 2000;

// Sessions. Table training_logs (horsegpt schema, row security on): one ride, session, fitness workout or rest day (rider_id = me).

export type TrainingLog = {
  id: string; animal_id: string | null; kind: string; on_date: string; minutes: number | null; what: string | null;
  how_it_went: number | null; notes: string | null; run_time_ms: number | null; distance_m: number | null;
  avg_speed_mps: number | null; max_speed_mps: number | null; gps_accuracy_m: number | null; gaits: Gaits | null;
  source: string; created_at: string; rider_id: string;
  riding_for: string | null; rate_cents: number | null; rate_per: string | null; billable: boolean;
};
export type TrainingLogFull = TrainingLog & { route: Route | null };

const LOG_COLS = "id,animal_id,kind,on_date,minutes,what,how_it_went,notes,run_time_ms,distance_m,avg_speed_mps,max_speed_mps,gps_accuracy_m,gaits,source,created_at,rider_id,riding_for,rate_cents,rate_per,billable";
export const num = (v: unknown) => (v == null ? null : Number(v));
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
  const { data, error } = await q.order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(Math.min(opts.limit ?? 200, MAX_LOG_ROWS));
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
