"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { loadRidePrefs } from "../data/prefs";
import { getLog } from "../data/rides";
import { cutZone, lineLength } from "../domain/route-line";
import { climbOf } from "../domain/climb";
import { thinRoute, type Pt } from "../domain/ride-core";
import { isVisibility } from "../domain/ride-rules";
import { ID_CHARS } from "../config/limits";
import { MAX_LATITUDE, MAX_LONGITUDE } from "@core/config/units";

const NAME_CHARS = 80;
const ABOUT_CHARS = 500;
const DRAWN_CHARS = 60_000;
const MOST_DRAWN = 500;
const MOST_POINTS = 2000;

function drawnPoints(raw: string): Pt[] {
  try {
    const list = JSON.parse(raw) as unknown[];
    const good = (p: unknown): p is [number, number] => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= MAX_LONGITUDE && Math.abs(p[1]) <= MAX_LATITUDE;
    return Array.isArray(list) && list.length <= MOST_DRAWN && list.every(good) ? list.map((p) => [p[0], p[1], 0]) : [];
  } catch { return []; }
}

/** A route from one of my rides (logId) or from points drawn (points). A shared one never shows the hidden zone. */
export async function saveRouteAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    const name = str(f, "name", NAME_CHARS);
    if (!name) return { ok: false, message: "Give the route a name." };
    const visibility = str(f, "visibility", ID_CHARS);
    if (!isVisibility(visibility)) return { ok: false, message: "Pick who can see it." };
    const fromRide = f.has("logId");
    const log = fromRide ? await getLog(str(f, "logId", ID_CHARS)) : null;
    if (fromRide && (!log || log.rider_id !== userId)) return { ok: false, message: "Pick one of your rides." };
    let pts: Pt[] = fromRide ? log?.route?.coordinates ?? [] : drawnPoints(str(f, "points", DRAWN_CHARS));
    if (visibility !== "private") pts = cutZone(pts, (await loadRidePrefs()).zone);
    const [start] = pts;
    if (!start || pts.length < 2) return { ok: false, message: fromRide ? "That ride's line is too short to share, or it is all inside your hidden zone." : "Add at least two points outside your hidden zone." };
    // Only the places are kept, not the times: a shared route never says when you were there.
    const coordinates = thinRoute(pts, MOST_POINTS).map((p) => [p[0], p[1], 0]);
    const { data, error } = await sb.from("ride_routes").insert({
      user_id: userId, name, about: str(f, "about", ABOUT_CHARS) || null, visibility, line: { type: "LineString", coordinates },
      distance_m: Math.round(lineLength(pts)), climb_m: climbOf(pts), start_lat: start[1], start_lng: start[0],
    }).select("id").single();
    if (error || !data) return { ok: false, message: savedError(error, "saveRoute").error };
    revalidatePath("/ride/routes");
    return { ok: true, id: (data as { id: string }).id, message: `${name} saved.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
