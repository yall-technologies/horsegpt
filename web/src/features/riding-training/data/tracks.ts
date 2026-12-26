import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import type { Route } from "../domain/ride-core";
import { num } from "./rides";

const TRACKS_SHOWN = 40;
const COLS = "id,animal_id,tracker,label,started_at,ended_at,done";

export type RideTrack = { id: string; animal_id: string | null; tracker: "person" | "horse"; label: string | null; started_at: string; ended_at: string | null; done: boolean };
export type RideTrackFull = RideTrack & { route: Route; breaks: number[]; accuracy_m: number | null };

/** My long tracks: the ones still to sort first, newest first. */
export async function listTracks(): Promise<Loaded<RideTrack>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("ride_tracks").select(COLS).eq("user_id", userId)
    .order("done", { ascending: true }).order("started_at", { ascending: false }).limit(TRACKS_SHOWN);
  return loaded((data ?? []) as RideTrack[], error, "listTracks");
}

export async function getTrack(id: string): Promise<{ track: RideTrackFull | null; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId || !/^[0-9a-f-]{36}$/i.test(id)) return { track: null, failed: false };
  const { data, error } = await sb.from("ride_tracks").select(`${COLS},route,breaks,accuracy_m`).eq("id", id).eq("user_id", userId).maybeSingle();
  const r = data as RideTrackFull | null;
  return { track: r ? { ...r, breaks: r.breaks ?? [], accuracy_m: num(r.accuracy_m) } : null, failed: Boolean(error) };
}

export async function markTrackDone(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("ride_tracks").update({ done: true }).eq("id", id).eq("user_id", userId);
  return error ? savedError(error, "markTrackDone") : { ok: true, id };
}

/** Puts a horse on one of my rides that has none. */
export async function setRideHorse(logId: string, animalId: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_logs").update({ animal_id: animalId }).eq("id", logId).eq("rider_id", userId).is("animal_id", null).select("id");
  if (error) return savedError(error, "setRideHorse");
  return data?.length ? { ok: true, id: logId } : { ok: false, error: "That ride already has a horse, or isn't yours." };
}
