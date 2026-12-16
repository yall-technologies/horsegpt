"use server";
import { revalidatePath } from "next/cache";
import { saveBarnPlace, saveUnits } from "@/lib/data/riding";
import { asUnits } from "@/lib/units";
import { findPlace } from "@/lib/weather";

// Member settings: units, and where the barn is (for weather).
export type ActionResult = { ok: boolean; message: string; label?: string };
const str = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";

function refreshAll() { revalidatePath("/", "layout"); }

export async function saveUnitsAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const u = asUnits({ weight: str(f, "weight"), height: str(f, "height"), distance: str(f, "distance"), temp: str(f, "temp") });
    const r = await saveUnits(u);
    if (!r.ok) return { ok: false, message: r.error };
    refreshAll();
    return { ok: true, message: "Units saved. Every screen now shows them." };
  } catch { return { ok: false, message: OFFLINE }; }
}

/** Save the barn by ZIP or town (looked up), or by latitude and longitude (from the phone or typed). */
export async function saveBarnAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    if (str(f, "clear") === "1") {
      const r = await saveBarnPlace(null);
      if (!r.ok) return { ok: false, message: r.error };
      refreshAll();
      return { ok: true, message: "Barn location removed." };
    }
    const latIn = str(f, "lat", 20), lonIn = str(f, "lon", 20);
    let place: { label: string; lat: number; lon: number } | null = null;
    if (latIn || lonIn) {
      const lat = Number(latIn), lon = Number(lonIn);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return { ok: false, message: "Latitude is between -90 and 90 and longitude between -180 and 180, for example 32.76 and -97.80." };
      }
      place = { label: str(f, "label") || `${lat.toFixed(3)}, ${lon.toFixed(3)}`, lat, lon };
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
