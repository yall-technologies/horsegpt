"use server";
import { redirect } from "next/navigation";
import { getLog } from "../data/rides";
import { deleteLog, saveMergedRide } from "../data/ride-write";
import { NO_SIGNAL, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { mergeBlock, mergeRides } from "../domain/merge-rides";
import { thinRoute } from "../domain/ride-core";
import { db } from "@core/data/db";
import { ID_CHARS } from "../config/limits";

/** Adds the second ride into this one. The second is deleted only after the merged one has saved. */
export async function mergeRideAction(_: FormResult, f: FormData): Promise<FormResult> {
  let done: string;
  try {
    const id = uuidOrNull(str(f, "id", ID_CHARS)), otherId = uuidOrNull(str(f, "other", ID_CHARS));
    if (!id || !otherId || id === otherId) return { ok: false, message: "Pick the other ride." };
    const [keep, other, { userId }] = await Promise.all([getLog(id), getLog(otherId), db()]);
    if (!keep || !other || keep.rider_id !== userId || other.rider_id !== userId) return { ok: false, message: "Both rides have to be yours." };
    const block = mergeBlock(keep, other);
    if (block) return { ok: false, message: block };
    const { points, ...numbers } = mergeRides(keep, other);
    const saved = await saveMergedRide(id, { ...numbers, route: { type: "LineString", coordinates: thinRoute(points) } });
    if (!saved.ok) return { ok: false, message: saved.error };
    const gone = await deleteLog(otherId);
    refresh();
    if (!gone.ok) return { ok: false, message: "The rides were merged, but the second one is still there. Delete it by hand." };
    done = id;
  } catch { return { ok: false, message: NO_SIGNAL }; }
  redirect(`/ride/${done}?merged=1`);
}
