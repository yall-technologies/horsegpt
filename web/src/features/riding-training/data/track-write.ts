import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import type { Pt } from "../domain/ride-core";

const DUPLICATE = "23505";
export type NewTrack = { clientRef: string; animalId: string | null; label: string | null; points: Pt[]; breaks: number[]; accuracyM: number | null };

/** Keeps a whole day (or one phone on one horse) as one track, to cut into rides later. Sent twice: the first one stays. */
export async function addTrack(t: NewTrack): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const first = t.points[0], last = t.points[t.points.length - 1];
  if (!first || !last) return { ok: false, error: "There is no GPS in this track yet, so there is nothing to sort." };
  const row = {
    user_id: userId, client_ref: t.clientRef, animal_id: t.animalId, tracker: t.animalId ? "horse" : "person", label: t.label,
    started_at: new Date(first[2]).toISOString(), ended_at: new Date(last[2]).toISOString(),
    route: { type: "LineString", coordinates: t.points }, breaks: t.breaks, accuracy_m: t.accuracyM,
  };
  const { data, error } = await sb.from("ride_tracks").insert(row).select("id").single();
  if (error?.code === DUPLICATE) {
    const { data: again } = await sb.from("ride_tracks").select("id").eq("client_ref", t.clientRef).eq("user_id", userId).maybeSingle();
    if (again) return { ok: true, id: (again as { id: string }).id };
  }
  return error || !data ? savedError(error, "addTrack") : { ok: true, id: (data as { id: string }).id };
}
