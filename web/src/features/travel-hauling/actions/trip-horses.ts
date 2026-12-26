"use server";
import { revalidatePath } from "next/cache";
import { addTripHorse, dropTripHorse, editTripHorse, markTripHorse, type TripHorseEdit } from "../data/trip-horses";
import { dayOrNull, text, textOrNull, timeOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { HORSE_STATUS, isKey } from "../domain/words";

const NAME_MAX = 120, NOTES_MAX = 1000, PLACE_MAX = 200, STALL_MAX = 40;

function refresh(f: FormData) {
  const trip = uuidOrNull(f, "trip");
  if (trip) revalidatePath(`/travel/trips/${trip}`);
  revalidatePath("/travel");
}

function horseIn(f: FormData, name: string): TripHorseEdit {
  return {
    animal_id: uuidOrNull(f, "animal"), horse_name: name, owner_name: textOrNull(f, "owner", NAME_MAX),
    feed_notes: textOrNull(f, "feed", NOTES_MAX), care_notes: textOrNull(f, "care", NOTES_MAX),
    pickup_place: textOrNull(f, "pickupPlace", PLACE_MAX), pickup_on: dayOrNull(f, "pickupOn"), pickup_time: timeOrNull(f, "pickupTime"),
    dropoff_place: textOrNull(f, "dropoffPlace", PLACE_MAX), dropoff_on: dayOrNull(f, "dropoffOn"), dropoff_time: timeOrNull(f, "dropoffTime"),
    stall: textOrNull(f, "stall", STALL_MAX),
  };
}

/** Saves a horse's feed, pick-up and drop-off, or adds somebody else's horse. */
export async function saveHorseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), row = uuidOrNull(f, "row"), name = text(f, "name", NAME_MAX);
  if (!trip) return { ok: false, message: "Reload the page and try again." };
  if (!name) return { ok: false, message: "Type the horse's name." };
  const r = row ? await editTripHorse(row, horseIn(f, name)) : await addTripHorse(trip, horseIn(f, name));
  if (!r.ok) return { ok: false, message: r.error };
  refresh(f);
  return { ok: true, id: r.id, message: `Saved ${name}.` };
}

/** Loaded, delivered, or back to not loaded. One of the trip's own horses gets its line first. */
export async function markHorseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), status = f.get("status"), name = text(f, "name", NAME_MAX);
  let row = uuidOrNull(f, "row");
  if (!isKey(HORSE_STATUS, status)) return { ok: false, message: "Pick one of the buttons." };
  if (!row) {
    const animal = uuidOrNull(f, "animal");
    if (!trip || !animal || !name) return { ok: false, message: "Reload the page and try again." };
    const made = await addTripHorse(trip, horseIn(f, name));
    if (!made.ok) return { ok: false, message: made.error };
    row = made.id;
  }
  const r = await markTripHorse(row, status);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(f);
  return { ok: true, message: `${name}: ${HORSE_STATUS[status].toLowerCase()}.` };
}

export async function removeHorseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const row = uuidOrNull(f, "row");
  if (!row) return { ok: false, message: "Reload the page and try again." };
  const r = await dropTripHorse(row);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(f);
  return { ok: true, message: "Horse taken off the trip." };
}
