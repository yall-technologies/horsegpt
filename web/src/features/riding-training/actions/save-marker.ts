"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { loadRideRules } from "../data/load-rules";
import { getPlace } from "../data/places";
import { NO_FIX, readFix } from "../data/read-readings";
import { ID_CHARS } from "../config/limits";

const NAME_CHARS = 40;
const MOST_MARKERS = 60;

/** Marks a new barrel, pole or letter where the rider stands, or moves one already marked (markerId). */
export async function saveMarkerAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const rules = await loadRideRules();
    if (!rules.on.markers) return { ok: false, message: "This is switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    const { place, markers } = await getPlace(str(f, "placeId", ID_CHARS));
    if (!place) return { ok: false, message: "That place isn't yours, or it was removed." };
    const fix = readFix(f, rules);
    if (!fix) return { ok: false, message: NO_FIX };
    const spot = { lat: fix.lat, lng: fix.lng, accuracy_m: Math.round(fix.accuracyM * 100) / 100, samples: fix.samples };
    const old = markers.find((m) => m.id === uuidOrNull(str(f, "markerId", ID_CHARS)));
    const name = old?.name ?? str(f, "name", NAME_CHARS);
    if (!name) return { ok: false, message: "Give the marker a name." };
    const seq = Math.max(0, ...markers.map((m) => m.seq)) + 1;
    if (!old && seq > MOST_MARKERS) return { ok: false, message: "This place has as many markers as it can hold." };
    const { error } = old
      ? await sb.from("ride_markers").update(spot).eq("id", old.id).eq("user_id", userId)
      : await sb.from("ride_markers").insert({ user_id: userId, place_id: place.id, seq, name, ...spot });
    if (error) return { ok: false, message: savedError(error, "saveMarker").error };
    revalidatePath(`/ride/arena/${place.id}`);
    return { ok: true, message: `${name} marked from ${fix.samples} GPS readings.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
