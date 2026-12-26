import "server-only";
import { cache } from "react";
import { db, savedError, type Saved } from "@core/data/db";
import { isVisibility } from "../domain/ride-rules";
import type { RidePrefs } from "../domain/ride-prefs";
import { loadRideRules } from "./load-rules";

type Row = {
  rest_days: number | null; visibility: string | null; spoken: boolean; spoken_every_m: number; battery_saver: boolean;
  zone_lat: number | null; zone_lng: number | null; zone_m: number | null; pins: string[];
};
const SPOKEN_EVERY_M = 1609;

export const loadRidePrefs = cache(async (): Promise<RidePrefs> => {
  const [{ sb, userId }, rules] = await Promise.all([db(), loadRideRules()]);
  const { data, error } = userId
    ? await sb.from("ride_prefs").select("rest_days,visibility,spoken,spoken_every_m,battery_saver,zone_lat,zone_lng,zone_m,pins").eq("user_id", userId).maybeSingle()
    : { data: null, error: null };
  // Never guess here: a missed read would share a private ride, or show the hidden zone.
  if (error) throw new Error(`ride_prefs: ${error.message}`);
  const r = data as Row | null;
  return {
    restDays: r?.rest_days ?? rules.restDaysWeek, visibility: isVisibility(r?.visibility) ? r.visibility : rules.visibility,
    spoken: r?.spoken ?? true, spokenEveryM: r?.spoken_every_m ?? SPOKEN_EVERY_M, batterySaver: r?.battery_saver ?? false,
    zone: r?.zone_lat != null && r.zone_lng != null && r.zone_m != null ? { lat: r.zone_lat, lng: r.zone_lng, m: r.zone_m } : null,
    pins: r?.pins ?? [], saved: r !== null,
  };
});

/** Changes only what is given; everything else stays as it was. */
export async function saveRidePrefs(p: Partial<Omit<RidePrefs, "saved">>): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const row = {
    user_id: userId,
    ...(p.restDays !== undefined && { rest_days: p.restDays }), ...(p.visibility !== undefined && { visibility: p.visibility }),
    ...(p.spoken !== undefined && { spoken: p.spoken }), ...(p.spokenEveryM !== undefined && { spoken_every_m: p.spokenEveryM }),
    ...(p.batterySaver !== undefined && { battery_saver: p.batterySaver }), ...(p.pins !== undefined && { pins: p.pins }),
    ...(p.zone !== undefined && { zone_lat: p.zone?.lat ?? null, zone_lng: p.zone?.lng ?? null, zone_m: p.zone?.m ?? null }),
  };
  const { error } = await sb.from("ride_prefs").upsert(row, { onConflict: "user_id" });
  return error ? savedError(error, "saveRidePrefs") : { ok: true, id: userId };
}
