"use server";
import { saveBarnPlace } from "@/lib/data/riding";
import { findPlace } from "@/lib/weather";
import { ActionResult, refreshAll } from "../domain/settings-actions-shared";
import { OFFLINE, str } from "../domain/form-helpers";

/** Save the barn by ZIP or town (looked up), or by latitude and longitude (from the phone or typed). */
const BARE_3 = 3;
const BARE_20 = 20;
const BARE_90 = 90;
const BARE_180 = 180;
export async function saveBarnAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    if (str(f, "clear") === "1") {
      const r = await saveBarnPlace(null);
      if (!r.ok) return { ok: false, message: r.error };
      refreshAll();
      return { ok: true, message: "Barn location removed." };
    }
    const latIn = str(f, "lat", BARE_20), lonIn = str(f, "lon", BARE_20);
    let place: { label: string; lat: number; lon: number } | null = null;
    if (latIn || lonIn) {
      const lat = Number(latIn), lon = Number(lonIn);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > BARE_90 || Math.abs(lon) > BARE_180) {
        return { ok: false, message: "Latitude is between -90 and 90 and longitude between -180 and 180, for example 32.76 and -97.80." };
      }
      place = { label: str(f, "label") || `${lat.toFixed(BARE_3)}, ${lon.toFixed(BARE_3)}`, lat, lon };
    } else {
      const q = str(f, "q");
      if (!q) return { ok: false, message: "Type a US ZIP code or town, or use your phone's location." };
      try { place = await findPlace(q); } catch { return { ok: false, message: "Place search isn't answering right now. Try again, or use your phone's location." }; }
      if (!place) return { ok: false, message: `We couldn't find "${q}" in the US. Try a 5-digit ZIP code, or "Town, State".` };
    }
    const r = await saveBarnPlace(place);
    if (!r.ok) return { ok: false, message: r.error };
    refreshAll();
    return { ok: true, message: `Barn location saved: ${place.label}.`, label: place.label };
  } catch { return { ok: false, message: OFFLINE }; }
}
