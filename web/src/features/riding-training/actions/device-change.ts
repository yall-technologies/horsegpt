"use server";
import { revalidatePath } from "next/cache";
import { MAX_LATITUDE, MAX_LONGITUDE } from "@core/config/units";
import { db, savedError } from "@core/data/db";
import { checkHorse, NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";

/** Moves a strap or tag to another horse, notes that a tag was just seen, or removes it. The button says which in "do". */
export async function changeDeviceAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("sensors"))) return { ok: false, message: "Straps and tags are switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again." };
    const id = uuidOrNull(str(f, "id"));
    const what = str(f, "do");
    if (!id) return { ok: false, message: "Reload and try again." };
    let patch: Record<string, unknown> | null = null;
    let said = "Removed.";
    if (what === "horse") {
      const horse = await checkHorse(str(f, "horse"));
      if (!horse.ok) return { ok: false, message: horse.message };
      patch = { animal_id: horse.id };
      said = horse.name ? `Now on ${horse.name}.` : "Now on no horse.";
    } else if (what === "seen") {
      const lat = str(f, "lat") ? Number(str(f, "lat")) : null;
      const lng = str(f, "lng") ? Number(str(f, "lng")) : null;
      const placed = lat !== null && lng !== null && Math.abs(lat) <= MAX_LATITUDE && Math.abs(lng) <= MAX_LONGITUDE;
      // No place this time: the old one is cleared, so a new time never sits next to an old spot.
      patch = { last_seen_at: new Date().toISOString(), last_lat: placed ? lat : null, last_lng: placed ? lng : null };
      said = placed ? "Seen just now, with your place." : "Seen just now. Your place wasn't available, so only the time is kept.";
    } else if (what !== "remove") return { ok: false, message: "Reload and try again." };
    const table = sb.from("ride_devices");
    const { data, error } = await (patch ? table.update(patch) : table.delete()).eq("id", id).eq("user_id", userId).select("id");
    if (error) return { ok: false, message: savedError(error, "change ride device").error };
    if (!data?.length) return { ok: false, message: "That one isn't yours, or it was already removed." };
    revalidatePath("/ride/devices");
    return { ok: true, message: said };
  } catch {
    return { ok: false, message: NO_SIGNAL };
  }
}
