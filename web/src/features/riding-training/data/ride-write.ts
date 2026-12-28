import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import type { Gaits, Route } from "../domain/ride-core";
import { unaskedVisibility, type Visibility } from "../domain/ride-rules";
import { loadRidePrefs } from "./prefs";
import type { RideWeather } from "./rides";

export type NewLog = {
  animalId: string | null; kind: string; onDate: string; minutes: number | null; what: string | null; howItWent: number | null;
  notes: string | null; source?: "manual" | "gps" | "import"; distanceM?: number | null; avgMps?: number | null; maxMps?: number | null;
  accuracyM?: number | null; gaits?: Gaits | null; route?: Route | null; clientRef?: string | null; runTimeMs?: number | null;
  ridingFor?: string | null; rateCents?: number | null; ratePer?: "ride" | "hour" | null; billable?: boolean;
  dayType?: string | null; visibility?: Visibility; startedAt?: string | null; climbM?: number | null; weather?: RideWeather | null;
  trackId?: string | null; planId?: string | null; routeId?: string | null;
};
export type Billing = Pick<NewLog, "ridingFor" | "rateCents" | "ratePer" | "billable">;

/** Saves one ride or session. Who sees it: what the rider picked on the screen, else no further than the horse's people. */
export async function addLog(l: NewLog): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const visibility = l.visibility ?? unaskedVisibility((await loadRidePrefs()).visibility);
  const row = {
    rider_id: userId, animal_id: l.animalId, kind: l.kind, on_date: l.onDate, minutes: l.minutes, what: l.what, how_it_went: l.howItWent,
    notes: l.notes, source: l.source ?? "manual", distance_m: l.distanceM ?? null, avg_speed_mps: l.avgMps ?? null, max_speed_mps: l.maxMps ?? null,
    gps_accuracy_m: l.accuracyM ?? null, gaits: l.gaits ?? null, route: l.route ?? null, client_ref: l.clientRef ?? null, run_time_ms: l.runTimeMs ?? null,
    riding_for: l.ridingFor ?? null, rate_cents: l.rateCents ?? null, rate_per: l.ratePer ?? null, billable: l.billable ?? false,
    day_type: l.dayType ?? null, visibility, started_at: l.startedAt ?? null, climb_m: l.climbM ?? null, weather: l.weather ?? null,
    track_id: l.trackId ?? null, plan_id: l.planId ?? null, route_id: l.routeId ?? null,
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

export async function updateLog(id: string, l: Pick<NewLog, "animalId" | "kind" | "onDate" | "minutes" | "what" | "howItWent" | "notes" | "dayType" | "visibility"> & Billing): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_logs").update({
    animal_id: l.animalId, kind: l.kind, on_date: l.onDate, minutes: l.minutes, what: l.what, how_it_went: l.howItWent, notes: l.notes,
    riding_for: l.ridingFor ?? null, rate_cents: l.rateCents ?? null, rate_per: l.ratePer ?? null, billable: l.billable ?? false,
    ...(l.dayType !== undefined && { day_type: l.dayType }), ...(l.visibility !== undefined && { visibility: l.visibility }),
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

/** Changes a few columns of one of my own rides. */
export async function patchMyLog(id: string, patch: Partial<{ animal_id: string | null; visibility: Visibility; gait_edit: Gaits | null }>): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_logs").update(patch).eq("id", id).eq("rider_id", userId).select("id");
  if (error) return savedError(error, "patchMyLog");
  return data?.length ? { ok: true, id } : { ok: false, error: "That ride isn't yours to change, or it was deleted." };
}

/** Writes the numbers and line of a merged ride onto the one that stays. */
export async function saveMergedRide(id: string, patch: Record<string, unknown>): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_logs").update(patch).eq("id", id).eq("rider_id", userId).select("id");
  if (error) return savedError(error, "saveMergedRide");
  return data?.length ? { ok: true, id } : { ok: false, error: "That ride isn't yours to change, or it was deleted." };
}

/** Heart rate through one of my rides, from a strap or a ride file. Nothing to save is fine. */
export async function saveHeart(logId: string, source: "strap" | "file", samples: [number, number][]): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!samples.length) return { ok: true, id: logId };
  const bpm = samples.map(([, b]) => b);
  const row = { user_id: userId, log_id: logId, source, avg_bpm: Math.round(bpm.reduce((s, b) => s + b, 0) / bpm.length), max_bpm: Math.max(...bpm), samples };
  const { error } = await sb.from("ride_heart").insert(row);
  return error && error.code !== "23505" ? savedError(error, "saveHeart") : { ok: true, id: logId };
}
