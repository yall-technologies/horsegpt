"use server";
import { TEXT, YEARS } from "../config/limits";
import { NOT_SAVED, cents, id, text, ticked, whole, refuse, type Result } from "../domain/form";
import { saved } from "../services/saved";
import { stallionDesk } from "../services/stallion-desk";

const MOST_PLACES = 10_000;
/** One season: its fees, places and guarantee. Saving a year that is already there changes it. */
export async function saveSeason(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), sb = await stallionDesk(animal);
  if (!sb) return refuse("Only the stallion's side can change his seasons.");
  const year = whole(f, "season_year", YEARS.first, YEARS.last), places = whole(f, "places", 0, MOST_PLACES);
  const fees = { fee_cents: cents(f, "fee"), booking_fee_cents: cents(f, "booking_fee"), chute_fee_cents: cents(f, "chute_fee") };
  if (!year) return refuse("Type the season's year.");
  if (Number.isNaN(places)) return refuse("Places should be a whole number, or blank for no limit.");
  if (Object.values(fees).some((v) => Number.isNaN(v))) return refuse("Fees should be dollars, like 2500.");
  const row = { ...fees, places, live_foal: ticked(f, "live_foal"), is_open: ticked(f, "is_open"), note: text(f, "note", TEXT.note) };
  const { error } = await sb.from("stallion_seasons").upsert({ animal_id: animal, season_year: year, ...row }, { onConflict: "animal_id,season_year" });
  return error ? refuse(NOT_SAVED) : saved(`The ${year} season is saved.`);
}
