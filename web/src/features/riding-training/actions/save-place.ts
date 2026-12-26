"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { PLACE_KINDS } from "../data/places";
import { NO_FIX, readFix } from "../data/read-readings";

const NAME_CHARS = 80;
const KEY_CHARS = 60;
const MIN_RADIUS_M = 10;
const MAX_RADIUS_M = 2000;

export async function saveRidePlaceAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const rules = await loadRideRules();
    if (!rules.on.markers) return { ok: false, message: "This is switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    const name = str(f, "name", NAME_CHARS);
    if (!name) return { ok: false, message: "Give the place a name." };
    const kind = PLACE_KINDS.find(([k]) => k === str(f, "kind", KEY_CHARS))?.[0] ?? "arena";
    const patterns = await rideList("pattern");
    const pattern = patterns.rows.find((p) => p.key === str(f, "pattern", KEY_CHARS))?.key ?? null;
    const fix = readFix(f, rules);
    if (!fix) return { ok: false, message: NO_FIX };
    const radius = Math.round(Math.min(MAX_RADIUS_M, Math.max(MIN_RADIUS_M, rules.placeRadiusM)));
    const { data, error } = await sb.from("ride_places").insert({ user_id: userId, name, kind, pattern, lat: fix.lat, lng: fix.lng, radius_m: radius }).select("id").single();
    if (error || !data) return { ok: false, message: savedError(error, "savePlace").error };
    revalidatePath("/ride/arena");
    return { ok: true, id: (data as { id: string }).id, message: `${name} saved. Open it to mark its markers.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
