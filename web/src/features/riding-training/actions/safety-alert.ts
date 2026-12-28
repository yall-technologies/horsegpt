"use server";
import { revalidatePath } from "next/cache";
import { myCheckin, safetyAlert } from "../data/safety";
import { NO_SIGNAL, type FormResult } from "../data/action-shared";
import { MAX_LATITUDE, MAX_LONGITUDE } from "@core/config/units";

/** "I need help" or a fall nobody cancelled: tell the watchers now, with the last known position. */
export async function safetyAlertAction(lat: number | null, lng: number | null): Promise<FormResult> {
  try {
    const c = await myCheckin();
    if (!c) return { ok: false, message: "No check-in is running, so no one could be told. If you're hurt, call 911." };
    const okPos = lat != null && lng != null && Math.abs(lat) <= MAX_LATITUDE && Math.abs(lng) <= MAX_LONGITUDE;
    const r = await safetyAlert(c.id, okPos ? lat : null, okPos ? lng : null);
    if (!r.ok) return { ok: false, message: `${r.error} If you're hurt, call 911.` };
    revalidatePath("/ride/safety");
    return { ok: true, message: `Help alert sent to your watchers${okPos ? " with your location" : ""}. If you're hurt, call 911 too.` };
  } catch { return { ok: false, message: `${NO_SIGNAL} If you're hurt, call 911.` }; }
}
