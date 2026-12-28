"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, checkHorse, uuidOrNull, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { addTrack } from "../data/track-write";
import { cleanRoute, type Pt } from "../domain/ride-core";

const LABEL_CHARS = 80;
const MOST_BREAKS = 2000;
export type SentTrack = { clientRef: string; horse: string; label: string; points: Pt[]; breaks: number[]; accuracyM: number | null };

/** Saves a whole-day track. The rider then cuts it into rides on My day. */
export async function saveTrackAction(t: SentTrack): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("allDay"))) return { ok: false, message: "Whole-day tracks are switched off right now. Yours is kept on this phone." };
    const clientRef = uuidOrNull(String(t?.clientRef ?? ""));
    const points = cleanRoute({ coordinates: t?.points }, Number.MAX_SAFE_INTEGER)?.coordinates;
    if (!clientRef || !points || points.length < 2) return { ok: false, message: "There is no GPS in this track yet, so there is nothing to sort." };
    const horse = await checkHorse(String(t.horse ?? ""));
    if (!horse.ok) return horse;
    const breaks = (Array.isArray(t.breaks) ? t.breaks : []).filter((n) => Number.isInteger(n) && n > 0 && n < points.length).slice(0, MOST_BREAKS);
    const accuracyM = typeof t.accuracyM === "number" && t.accuracyM >= 0 ? t.accuracyM : null;
    const saved = await addTrack({ clientRef, animalId: horse.id, label: String(t.label ?? "").trim().slice(0, LABEL_CHARS) || null, points, breaks, accuracyM });
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/ride/day");
    return { ok: true, id: saved.id, message: "Saved. Now cut it into rides." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
