import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { Gaits, Route } from "../domain/ride-core";
import type { Visibility } from "../domain/ride-rules";

const MAX_LOG_ROWS = 2000;

// Sessions. Table training_logs (horsegpt schema, row security on): one ride, session, fitness workout or rest day (rider_id = me).

export type TrainingLog = {
  id: string; animal_id: string | null; kind: string; on_date: string; minutes: number | null; what: string | null;
  how_it_went: number | null; notes: string | null; run_time_ms: number | null; distance_m: number | null;
  avg_speed_mps: number | null; max_speed_mps: number | null; gps_accuracy_m: number | null; gaits: Gaits | null;
  source: string; created_at: string; rider_id: string;
  riding_for: string | null; rate_cents: number | null; rate_per: string | null; billable: boolean;
  day_type: string | null; visibility: Visibility | null; started_at: string | null; climb_m: number | null; weather: RideWeather | null;
  track_id: string | null; plan_id: string | null; route_id: string | null; gait_edit: Gaits | null;
};
/** What it was like at the start: outdoor temperature in C, wind in m/s, and the plain word for the sky. */
export type RideWeather = { temp_c: number; wind_mps: number; words: string };
export type TrainingLogFull = TrainingLog & { route: Route | null };

const LOG_COLS = "id,animal_id,kind,on_date,minutes,what,how_it_went,notes,run_time_ms,distance_m,avg_speed_mps,max_speed_mps,gps_accuracy_m,gaits,source,created_at,rider_id,riding_for,rate_cents,rate_per,billable,day_type,visibility,started_at,climb_m,weather,track_id,plan_id,route_id,gait_edit";
export const num = (v: unknown) => (v == null ? null : Number(v));
const toLog = (r: TrainingLog): TrainingLog => ({
  ...r, distance_m: num(r.distance_m), avg_speed_mps: num(r.avg_speed_mps), max_speed_mps: num(r.max_speed_mps), gps_accuracy_m: num(r.gps_accuracy_m), climb_m: num(r.climb_m),
});

/** My sessions, newest first. */
export async function listLogs(opts: { horseId?: string | null; from?: string; gpsOnly?: boolean; noHorse?: boolean; limit?: number } = {}): Promise<Loaded<TrainingLog>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  let q = sb.from("training_logs").select(LOG_COLS).eq("rider_id", userId);
  if (opts.horseId) q = q.eq("animal_id", opts.horseId);
  if (opts.from) q = q.gte("on_date", opts.from);
  if (opts.gpsOnly) q = q.eq("source", "gps");
  if (opts.noHorse) q = q.is("animal_id", null).not("kind", "in", "(rest,fitness)");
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

const CHOICES_MOST = 100;
/** My other rides on the same horse or the same saved route, newest first. */
export async function compareChoices(log: TrainingLog): Promise<Loaded<TrainingLog>> {
  const [horse, route] = await Promise.all([
    log.animal_id ? listLogs({ horseId: log.animal_id, limit: CHOICES_MOST }) : null,
    log.route_id ? listRouteRides(log.route_id) : null,
  ]);
  const byId = new Map([...(horse?.rows ?? []), ...(route?.rows ?? [])].map((r) => [r.id, r]));
  byId.delete(log.id);
  return { rows: [...byId.values()].filter((r) => r.kind !== "rest").sort((a, b) => b.on_date.localeCompare(a.on_date)), failed: Boolean(horse?.failed || route?.failed) };
}

async function listRouteRides(routeId: string): Promise<Loaded<TrainingLog>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("training_logs").select(LOG_COLS).eq("rider_id", userId).eq("route_id", routeId).order("on_date", { ascending: false }).limit(CHOICES_MOST);
  const out = loaded((data ?? []) as TrainingLog[], error, "listRouteRides");
  return { rows: out.rows.map(toLog), failed: out.failed };
}

/** Heart rate saved for a ride, and the highest reading on any ride of that horse that I may see. */
export async function rideHeart(logId: string, animalId: string | null): Promise<{ samples: unknown; avg: number; max: number; horseMax: number } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("ride_heart").select("samples,avg_bpm,max_bpm").eq("log_id", logId).maybeSingle();
  const row = data as { samples: unknown; avg_bpm: number; max_bpm: number } | null;
  if (!row) return null;
  let horseMax = row.max_bpm;
  if (animalId) {
    const ids = (await listLogs({ horseId: animalId, limit: CHOICES_MOST })).rows.map((r) => r.id);
    if (ids.length) {
      const top = await sb.from("ride_heart").select("max_bpm").in("log_id", ids).order("max_bpm", { ascending: false }).limit(1);
      horseMax = Math.max(horseMax, (top.data as { max_bpm: number }[] | null)?.[0]?.max_bpm ?? 0);
    }
  }
  return { samples: row.samples, avg: row.avg_bpm, max: row.max_bpm, horseMax };
}
