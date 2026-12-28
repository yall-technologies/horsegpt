"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { getPlace } from "../data/places";
import { getLog } from "../data/rides";
import { findRuns, runKindOf } from "../domain/find-runs";
import { ID_CHARS } from "../config/limits";

/** Looks for runs in one of my saved rides. The route is read from the database, never from the browser. */
export async function findPlaceRunsAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("markers"))) return { ok: false, message: "This is switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again." };
    const [{ place, markers }, log] = await Promise.all([getPlace(str(f, "placeId", ID_CHARS)), getLog(str(f, "logId", ID_CHARS))]);
    if (!place || !log || log.rider_id !== userId) return { ok: false, message: "Pick one of your rides." };
    const kind = runKindOf(place.pattern);
    if (!kind) return { ok: false, message: "Runs are found for cloverleaf barrels, poles and your own patterns." };
    const runs = findRuns(log.route?.coordinates ?? [], markers, kind);
    if (!runs.length) return { ok: true, message: "No runs found in that ride. A run passes every marker in order, faster than a walk." };
    const rows = runs.map((r) => ({
      user_id: userId, log_id: log.id, place_id: place.id, pattern: place.pattern, from_ms: r.fromMs, to_ms: r.toMs, seconds: r.seconds, path: r.path,
      marks: r.order.map((i) => ({ name: markers[i]!.name, closest_m: Math.round(r.closestM[i]! * 100) / 100 })),
    }));
    const { error } = await sb.from("ride_runs").upsert(rows, { onConflict: "log_id,from_ms", ignoreDuplicates: true });
    if (error) return { ok: false, message: savedError(error, "findRuns").error };
    revalidatePath(`/ride/arena/${place.id}`);
    return { ok: true, message: `Found ${runs.length} ${runs.length === 1 ? "run" : "runs"}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
