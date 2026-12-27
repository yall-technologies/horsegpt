import "server-only";
import { revalidatePath } from "next/cache";
import { listStops, type TravelStop } from "@/lib/data/travel";
import { findPlace } from "@/lib/weather";
import { type TripStopEdit } from "../data/trip-stops";
import { dayOrNull, isPhone, numberIn, text, textOrNull, timeOrNull } from "../domain/form";
import { isKey, STOP_REASONS } from "../domain/words";

export const NAME_MAX = 160;
const PLACE_MAX = 200;
const CONFIRMATION_MAX = 80;
const PHONE_MAX = 25;
const NOTES_MAX = 500;
const NIGHTS_MAX = 60;
const MAX_LAT = 90;
const MAX_LNG = 180;
export const RELOAD = { ok: false, message: "Reload the page and try again." } as const;
export function refresh(trip: string | null) {
  if (trip) revalidatePath(`/travel/trips/${trip}`);
  revalidatePath("/travel");
}
async function lookUp(place: string | null): Promise<{ lat: number | null; lng: number | null }> {
  try {
    const hit = place ? await findPlace(place) : null;
    return { lat: hit?.lat ?? null, lng: hit?.lon ?? null };
  } catch {
    return { lat: null, lng: null };
  }
}
/** The fields the add and edit forms share, or words saying what is wrong. A changed town is looked up again. */
export async function stopIn(f: FormData): Promise<TripStopEdit | string> {
  const reason = f.get("reason"), nights = numberIn(f, "nights", 0, NIGHTS_MAX), phone = textOrNull(f, "phone", PHONE_MAX);
  if (!isKey(STOP_REASONS, reason)) return "Pick what the stop is for.";
  if (nights === "bad") return `Nights is a number from 0 to ${NIGHTS_MAX}.`;
  if (phone && !isPhone(phone)) return "That phone number doesn't look right.";
  const place = textOrNull(f, "place", PLACE_MAX);
  const lat = numberIn(f, "lat", -MAX_LAT, MAX_LAT, false), lng = numberIn(f, "lng", -MAX_LNG, MAX_LNG, false);
  const kept = place === textOrNull(f, "was", PLACE_MAX) && typeof lat === "number" && typeof lng === "number";
  return {
    name: text(f, "name", NAME_MAX), place, ...(kept ? { lat, lng } : await lookUp(place)), reason, arrive_on: dayOrNull(f, "day"), arrive_time: timeOrNull(f, "time"),
    nights, booked: f.get("booked") === "on", confirmation: textOrNull(f, "confirmation", CONFIRMATION_MAX), phone, notes: textOrNull(f, "notes", NOTES_MAX),
  };
}
export async function listedStop(id: string) {
  return (await listStops()).rows.find((s) => s.id === id) ?? null;
}
export const fromRow = (s: TravelStop) => ({
  stop_id: s.id, name: s.name.slice(0, NAME_MAX), place: [s.city, s.state].filter(Boolean).join(", "), lat: s.lat, lng: s.lng,
  phone: s.phone && isPhone(s.phone) ? s.phone : null,
});
