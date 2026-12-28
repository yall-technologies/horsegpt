"use server";
import { revalidatePath } from "next/cache";
import { MAX_LATITUDE, MAX_LONGITUDE } from "@core/config/units";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { loadRidePrefs, saveRidePrefs } from "../data/prefs";
import { isVisibility } from "../domain/ride-rules";
import { DAYS_PER_WEEK } from "../domain/measures";
import { spokenChoices, ZONE_CHOICES_M } from "../domain/ride-settings";

/** Saves the riding settings form. A choice left on "the usual" isn't sent, so it keeps following Admin's. */
export async function saveRideSettingsAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const patch: Parameters<typeof saveRidePrefs>[0] = { batterySaver: f.get("saver") === "on" };
    const visibility = str(f, "visibility");
    if (visibility) {
      if (!isVisibility(visibility)) return { ok: false, message: "Pick who sees new rides." };
      patch.visibility = visibility;
    }
    const rest = str(f, "restDays");
    if (rest) {
      const n = Number(rest);
      if (!Number.isInteger(n) || n < 0 || n > DAYS_PER_WEEK) return { ok: false, message: "Rest days are from 0 to 7." };
      patch.restDays = n;
    }
    if (await rideSwitchOn("voice")) {
      patch.spoken = f.get("spoken") === "on";
      const every = Number(str(f, "every"));
      if ([...spokenChoices("us"), ...spokenChoices("metric")].some((c) => c.m === every)) patch.spokenEveryM = every;
    }
    const zone = str(f, "zoneDo");
    if (zone === "clear") patch.zone = null;
    if (zone === "keep" || zone === "here") {
      const m = Number(str(f, "zoneM"));
      const before = (await loadRidePrefs()).zone;
      const at = zone === "keep" ? before : str(f, "lat") && str(f, "lng") ? { lat: Number(str(f, "lat")), lng: Number(str(f, "lng")) } : null;
      if (!at || !(Math.abs(at.lat) <= MAX_LATITUDE) || !(Math.abs(at.lng) <= MAX_LONGITUDE))
        return { ok: false, message: "We don't have your place yet. Tap Find my position, or leave the hidden zone off." };
      if (!ZONE_CHOICES_M.includes(m) && m !== before?.m) return { ok: false, message: "Pick a size for the hidden zone." };
      patch.zone = { lat: at.lat, lng: at.lng, m };
    }
    const saved = await saveRidePrefs(patch);
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/ride/settings");
    return { ok: true, message: "Your riding settings are saved." };
  } catch {
    return { ok: false, message: NO_SIGNAL };
  }
}
