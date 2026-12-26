"use server";
import { NOT_SAVED, id, refuse, type Result } from "../domain/form";
import { saved } from "../services/saved";
import { stallionDesk } from "../services/stallion-desk";

/** Takes it off his desk. */
export async function removeSeason(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), season = id(f, "season"), sb = await stallionDesk(animal);
  if (!sb || !season) return refuse("Only the stallion's side can change his seasons.");
  const { error } = await sb.from("stallion_seasons").delete().eq("id", season).eq("animal_id", animal);
  return error ? refuse(NOT_SAVED) : saved("Season removed. Bookings already made stay.");
}
