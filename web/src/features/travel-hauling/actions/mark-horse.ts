"use server";
import { markOwnHorse, markTripHorse } from "../data/trip-horses";
import { text, uuidOrNull, type FormResult } from "../domain/form";
import { HORSE_STATUS, isKey } from "../domain/words";
import { HORSE_MAX } from "../domain/horse-max";
import { refresh } from "../server/trip-horses-shared";

/** Loaded, delivered, or back to not loaded. One of the trip's own horses gets its line first. */
export async function markHorseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), status = f.get("status"), name = text(f, "name", HORSE_MAX.name);
  const row = uuidOrNull(f, "row"), animal = uuidOrNull(f, "animal");
  if (!isKey(HORSE_STATUS, status)) return { ok: false, message: "Pick one of the buttons." };
  const r = row ? await markTripHorse(row, status) : trip && animal ? await markOwnHorse(trip, animal, status) : null;
  if (!r || !name) return { ok: false, message: "Reload the page and try again." };
  if (!r.ok) return { ok: false, message: r.error };
  refresh(f);
  return { ok: true, message: `${name}: ${HORSE_STATUS[status].toLowerCase()}.` };
}
