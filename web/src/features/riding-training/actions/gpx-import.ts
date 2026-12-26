"use server";
import { rideSwitchOn } from "../data/load-rules";
import { addGpsRide } from "../data/gps-ride";
import { saveFileHeart } from "../data/ride-write";
import { checkHorse, NO_SIGNAL, refresh, uuidOrNull, type FormResult } from "../data/action-shared";
import { getUnits } from "../data/units";
import { cleanRoute, distWords } from "../domain/ride-core";
import { contentUuid, GPX_MAX_BEATS, GPX_MAX_POINTS, GPX_PAUSE_MS } from "../domain/gpx";
import { readBeats } from "../domain/heart";
import { db } from "@core/data/db";

export type GpxUpload = { horse: string; points: number[][]; breaks: number[]; beats: [number, number][] };

/** Saves a ride read from a GPX file. The numbers are worked out here from the points. */
export async function gpxImportAction(u: GpxUpload): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("files"))) return { ok: false, message: "This is switched off right now." };
    const { userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    if (!u || typeof u !== "object" || !Array.isArray(u.points) || u.points.length > GPX_MAX_POINTS) return { ok: false, message: "That ride didn't come through. Try again." };
    const points = cleanRoute({ coordinates: u.points }, GPX_MAX_POINTS)?.coordinates ?? [];
    if (points.length < 2 || points.some((p) => p[2] <= 0)) return { ok: false, message: "That file has no recorded ride in it." };
    const horse = await checkHorse(uuidOrNull(String(u.horse ?? "")) ?? "");
    if (!horse.ok) return horse;
    const breaks = Array.isArray(u.breaks) ? u.breaks.filter((n) => Number.isInteger(n) && n > 0) : [];
    const paused = new Set(breaks);
    const activeMs = points.reduce((ms, p, i) => {
      const dt = i && !paused.has(i) ? p[2] - (points[i - 1]?.[2] ?? p[2]) : 0;
      return dt <= GPX_PAUSE_MS ? ms + dt : ms;
    }, 0);
    // The rider is part of it, so two members with the same file each get their own ride.
    const clientRef = await contentUuid(`${userId}:${JSON.stringify(points)}`);
    const { saved, stats } = await addGpsRide({
      animalId: horse.id, kind: "ride", dayType: "ride", what: "Brought in from a file", howItWent: null, notes: null,
      clientRef, points, breaks, activeMs, source: "import", accuracyM: null,
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    const beats = readBeats((Array.isArray(u.beats) ? u.beats : []).slice(0, GPX_MAX_BEATS));
    if (beats.length) {
      const avg = Math.round(beats.reduce((s, b) => s + b.bpm, 0) / beats.length);
      await saveFileHeart(saved.id, beats.map((b) => [b.t, b.bpm]), avg, Math.max(...beats.map((b) => b.bpm)));
    }
    refresh();
    return { ok: true, id: saved.id, message: `Ride brought in: ${distWords(stats.distanceM, await getUnits())}${horse.name ? ` on ${horse.name}` : ""}. The same file again won't be saved twice.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
