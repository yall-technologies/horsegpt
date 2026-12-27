"use server";
import { revalidatePath } from "next/cache";
import { findPlace } from "@/lib/weather";
import { text, type FormResult } from "@features/travel-hauling/server";
import { addWeatherPlace } from "../data/weather-places";
import { PLACE_MAX } from "../domain/place";

export async function addPlaceAction(_: FormResult, f: FormData): Promise<FormResult> {
  const q = text(f, "q", PLACE_MAX.search);
  if (!q) return { ok: false, message: "Type a US ZIP code or town." };
  let found: Awaited<ReturnType<typeof findPlace>>;
  try { found = await findPlace(q); } catch { return { ok: false, message: "Place search isn't answering right now. Try again in a few minutes." }; }
  if (!found) return { ok: false, message: `We couldn't find "${q}" in the US. Try a 5-digit ZIP code, or "Town, State".` };
  const label = (text(f, "label", PLACE_MAX.label) || found.label).slice(0, PLACE_MAX.label);
  const r = await addWeatherPlace({ label, lat: found.lat, lng: found.lon });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/weather");
  return { ok: true, id: r.id, message: `Added ${label}. Pick it at the top to see its weather.` };
}
