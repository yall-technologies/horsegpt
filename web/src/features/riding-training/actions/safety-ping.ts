"use server";
import { myCheckin, safetyPing } from "../data/safety";
import { NO_SIGNAL } from "../data/action-shared";
import { MAX_LATITUDE, MAX_LONGITUDE } from "@core/config/units";

export async function safetyPingAction(lat: number, lng: number): Promise<{ ok: boolean; message?: string }> {
  try {
    const c = await myCheckin();
    if (!c) return { ok: false, message: "No check-in is running." };
    if (!(Math.abs(lat) <= MAX_LATITUDE && Math.abs(lng) <= MAX_LONGITUDE)) return { ok: false };
    const r = await safetyPing(c.id, lat, lng);
    if (!r.ok) return { ok: false, message: r.error };
    return { ok: true };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
