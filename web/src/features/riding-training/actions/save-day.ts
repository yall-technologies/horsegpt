"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, checkHorse, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { addGpsRide } from "../data/gps-ride";
import { loadRideRules } from "../data/load-rules";
import { rideList } from "../data/lists";
import { stableRef } from "../data/stable-ref";
import { getTrack, markTrackDone } from "../data/tracks";
import { isLogKind } from "../domain/ride-core";
import { blockPoints } from "../domain/split-track";
import { ID_CHARS, RATING_MAX } from "../config/limits";
import { MS_PER_MINUTE } from "@core/config/units";

const BLOCKS_CHARS = 50_000;
const MOST_BLOCKS = 100;
type Sent = { from: number; to: number; horse: string; day: string; how: number };

function readBlocks(raw: string, points: number): Sent[] | null {
  try {
    const list = JSON.parse(raw) as Sent[];
    const good = (b: Sent) => Number.isInteger(b?.from) && Number.isInteger(b.to) && b.from >= 0 && b.to > b.from && b.to < points;
    return Array.isArray(list) && list.length <= MOST_BLOCKS && list.every(good) ? list : null;
  } catch { return null; }
}

/** Saves each kept block of a long track as its own ride, then marks the track sorted. */
export async function saveDayAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const rules = await loadRideRules();
    if (!rules.on.allDay) return { ok: false, message: "This is switched off right now." };
    const id = uuidOrNull(str(f, "trackId", ID_CHARS));
    const [{ track }, types] = await Promise.all([getTrack(id ?? ""), rideList("day_type")]);
    if (!track) return { ok: false, message: "That track isn't yours, or it was deleted." };
    if (track.done) return { ok: false, message: "This track was already sorted." };
    const pts = track.route.coordinates;
    const blocks = readBlocks(str(f, "blocks", BLOCKS_CHARS), pts.length);
    if (!blocks) return { ok: false, message: "Those blocks didn't come through. Reload the page and try again." };
    for (const b of blocks) {
      const horse = await checkHorse(String(b.horse ?? ""));
      if (!horse.ok) return horse;
      const type = types.rows.find((t) => t.key === b.day);
      const kind = type?.detail.kind ?? "ride";
      const part = blockPoints(pts, b, track.breaks, rules.splitPauseMinutes * MS_PER_MINUTE);
      const { saved } = await addGpsRide({
        animalId: horse.id, kind: isLogKind(kind) ? kind : "ride", dayType: type?.key ?? null, what: null, notes: null,
        howItWent: Number.isInteger(b.how) && b.how >= 1 && b.how <= RATING_MAX ? b.how : null,
        trackId: track.id, clientRef: stableRef(`${track.id}:${pts[b.from]![2]}`), accuracyM: track.accuracy_m,
        points: part.points, breaks: part.breaks, activeMs: part.activeMs,
      });
      if (!saved.ok) return { ok: false, message: saved.error };
    }
    const done = await markTrackDone(track.id);
    if (!done.ok) return { ok: false, message: done.error };
    refresh();
    revalidatePath("/ride/day");
    revalidatePath(`/ride/day/${track.id}`);
    return { ok: true, message: `${blocks.length} ${blocks.length === 1 ? "ride" : "rides"} saved.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
