"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { rideList } from "../data/lists";
import { rideSwitchOn } from "../data/load-rules";
import { getLog } from "../data/rides";
import { findDrills } from "../domain/find-drills";
import { ID_CHARS } from "../config/limits";
import { MS_PER_SECOND } from "@core/config/units";

const KEY_CHARS = 60;

/** Saves a stretch found in one of my rides under a drill name from the list. */
export async function nameDrillAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("markers"))) return { ok: false, message: "This is switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    const [log, drills] = await Promise.all([getLog(str(f, "logId", ID_CHARS)), rideList("drill", true)]);
    if (!log || log.rider_id !== userId) return { ok: false, message: "That ride isn't yours, or it was deleted." };
    const drill = drills.rows.find((d) => d.key === str(f, "drill", KEY_CHARS));
    if (!drill) return { ok: false, message: "Pick which drill it was." };
    const pts = log.route?.coordinates ?? [];
    const found = findDrills(pts).find((d) => String(d.fromMs) === str(f, "fromMs", ID_CHARS));
    if (!found) return { ok: false, message: "That part of the ride wasn't found again. Reload the page." };
    const { error } = await sb.from("ride_runs").upsert({
      user_id: userId, log_id: log.id, from_ms: found.fromMs, to_ms: found.toMs, seconds: (found.toMs - found.fromMs) / MS_PER_SECOND,
      path: pts.filter((p) => p[2] >= found.fromMs && p[2] <= found.toMs), drill: drill.label, confirmed: true,
    }, { onConflict: "log_id,from_ms" });
    if (error) return { ok: false, message: savedError(error, "nameDrill").error };
    revalidatePath("/ride/drills");
    return { ok: true, message: `Saved as ${drill.label}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
