"use server";
import { revalidatePath } from "next/cache";
import { listStops, type TravelStop } from "@/lib/data/travel";
import { findPlace } from "@/lib/weather";
import { addTripStop, dropTripStop, editTripStop, moveTripStop, reachTripStop, type TripStopEdit } from "../data/trip-stops";
import { dayOrNull, isPhone, numberIn, text, textOrNull, timeOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { isKey, STOP_REASONS } from "../domain/words";

const NAME_MAX = 160, PLACE_MAX = 200, CONFIRMATION_MAX = 80, PHONE_MAX = 25, NOTES_MAX = 500, NIGHTS_MAX = 60, MAX_LAT = 90, MAX_LNG = 180;
const RELOAD = { ok: false, message: "Reload the page and try again." } as const;
const FROM_STOP_TYPE: Record<TravelStop["stopType"], keyof typeof STOP_REASONS> = { overnight: "overnight", pullover: "rest", arena: "show", vet: "vet", feed: "other", fuel: "fuel" };

function refresh(trip: string | null) {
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
async function stopIn(f: FormData): Promise<TripStopEdit | string> {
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

async function listedStop(id: string) {
  return (await listStops()).rows.find((s) => s.id === id) ?? null;
}
const fromRow = (s: TravelStop) => ({
  stop_id: s.id, name: s.name.slice(0, NAME_MAX), place: [s.city, s.state].filter(Boolean).join(", "), lat: s.lat, lng: s.lng,
  phone: s.phone && isPhone(s.phone) ? s.phone : null,
});

export async function addStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), pick = uuidOrNull(f, "stop");
  if (!trip) return RELOAD;
  const row = pick ? await listedStop(pick) : null;
  if (pick && !row) return { ok: false, message: "That stop isn't on the list any more. Pick another." };
  if (!row && !text(f, "name", NAME_MAX)) return { ok: false, message: "Type a name for the stop, or pick one from the list." };
  // A stop from the list brings its own town, so nothing typed there needs looking up.
  if (row) f.delete("place");
  const typed = await stopIn(f);
  if (typeof typed === "string") return { ok: false, message: typed };
  const stop = row ? { ...typed, ...fromRow(row), phone: typed.phone ?? fromRow(row).phone } : { ...typed, stop_id: null };
  const r = await addTripStop(trip, stop);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  return { ok: true, id: r.id, message: `Added ${stop.name}.` };
}

/** Puts a place from the stops list on a trip. Used by the stop pages: fields "trip" and "stop". */
export async function addStopToTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), pick = uuidOrNull(f, "stop");
  if (!trip || !pick) return { ok: false, message: "Pick a trip first." };
  const row = await listedStop(pick);
  if (!row) return { ok: false, message: "That stop isn't on the list any more." };
  const stop = { ...fromRow(row), reason: FROM_STOP_TYPE[row.stopType], arrive_on: null, arrive_time: null, nights: null, booked: false, confirmation: null, notes: null };
  const r = await addTripStop(trip, stop);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  return { ok: true, id: r.id, message: `Added ${stop.name} to your trip.` };
}

export async function editStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), id = uuidOrNull(f, "row");
  if (!trip || !id) return RELOAD;
  if (!text(f, "name", NAME_MAX)) return { ok: false, message: "Type a name for the stop." };
  const stop = await stopIn(f);
  if (typeof stop === "string") return { ok: false, message: stop };
  const r = await editTripStop(id, stop);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  return { ok: true, id: r.id, message: `Saved ${stop.name}.` };
}

export async function removeStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "row");
  if (!id) return RELOAD;
  const r = await dropTripStop(id);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(uuidOrNull(f, "trip"));
  return { ok: true, message: "Stop removed." };
}

export async function reachStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "row"), yes = f.get("yes") === "1";
  if (!id) return RELOAD;
  const r = await reachTripStop(id, yes);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(uuidOrNull(f, "trip"));
  return { ok: true, message: yes ? "Marked: you're here." : "Unmarked." };
}

export async function moveStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), id = uuidOrNull(f, "row"), by = f.get("by") === "up" ? -1 : 1;
  if (!trip || !id) return RELOAD;
  const r = await moveTripStop(trip, id, by);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  return { ok: true, message: "Order saved." };
}
