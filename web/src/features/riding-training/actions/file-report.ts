"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { rideList } from "../data/lists";
import { rideSwitchOn } from "../data/load-rules";
import { loadRidePrefs } from "../data/prefs";
import { getSavedRoute } from "../data/saved-routes";
import { inZone } from "../domain/route-line";
import { ID_CHARS } from "../config/limits";

const PLACE_CHARS = 80;
const NOTE_CHARS = 500;
const MOST_WORDS = 10;

export async function fileReportAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("trailReports"))) return { ok: false, message: "This is switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    const place = str(f, "place", PLACE_CHARS);
    if (!place) return { ok: false, message: "Say where it is." };
    const list = await rideList("trail_word");
    const picked = f.getAll("words").map(String);
    const words = list.rows.filter((w) => picked.includes(w.key)).map((w) => w.key).slice(0, MOST_WORDS);
    if (!words.length) return { ok: false, message: "Pick at least one thing you found." };
    const routeId = str(f, "routeId", ID_CHARS);
    const route = routeId ? (await getSavedRoute(routeId)).route : null;
    if (routeId && !route?.mine) return { ok: false, message: "Pick one of your routes." };
    const rawLat = str(f, "lat", ID_CHARS), rawLng = str(f, "lng", ID_CHARS);
    const spot = route ? [route.start_lng, route.start_lat] as const : rawLat && rawLng ? [Number(rawLng), Number(rawLat)] as const : null;
    if (!spot || !Number.isFinite(spot[0]) || !Number.isFinite(spot[1])) return { ok: false, message: "Use your position, or pick one of your routes." };
    if (inZone(spot, (await loadRidePrefs()).zone)) return { ok: false, message: "That spot is inside your hidden zone, so it wasn't shared." };
    const { data, error } = await sb.from("trail_reports").insert({
      user_id: userId, route_id: route?.id ?? null, place, lat: spot[1], lng: spot[0], words, note: str(f, "note", NOTE_CHARS) || null, seen_on: todayIn(await getTz()),
    }).select("id").single();
    if (error || !data) return { ok: false, message: savedError(error, "fileReport").error };
    revalidatePath("/ride/trails");
    revalidatePath("/ride/routes");
    return { ok: true, message: "Report shared with members." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
