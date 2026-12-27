"use server";
import { addTripHorse, editTripHorse } from "../data/trip-horses";
import { text, uuidOrNull, type FormResult } from "../domain/form";
import { HORSE_MAX } from "../domain/horse-max";
import { refresh, horseIn } from "../server/trip-horses-shared";

/** Saves a horse's feed, pick-up and drop-off, or adds somebody else's horse. */
export async function saveHorseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), row = uuidOrNull(f, "row"), name = text(f, "name", HORSE_MAX.name);
  if (!trip) return { ok: false, message: "Reload the page and try again." };
  if (!name) return { ok: false, message: "Type the horse's name." };
  const r = row ? await editTripHorse(row, horseIn(f, name)) : await addTripHorse(trip, horseIn(f, name));
  if (!r.ok) return { ok: false, message: r.error };
  refresh(f);
  return { ok: true, id: r.id, message: `Saved ${name}.` };
}
