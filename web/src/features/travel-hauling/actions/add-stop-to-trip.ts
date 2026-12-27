"use server";
import { type TravelStop } from "@/lib/data/travel";
import { addTripStop } from "../data/trip-stops";
import { uuidOrNull, type FormResult } from "../domain/form";
import { STOP_REASONS } from "../domain/words";
import { refresh, listedStop, fromRow } from "../server/trip-stops-shared";

const FROM_STOP_TYPE: Record<TravelStop["stopType"], keyof typeof STOP_REASONS> = { overnight: "overnight", pullover: "rest", arena: "show", vet: "vet", feed: "other", fuel: "fuel" };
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
