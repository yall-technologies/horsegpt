"use server";
import { revalidatePath } from "next/cache";
import { TEXT } from "../config/limits";
import { cents, id, text, ticked, whole, type Result } from "../domain/form";
import { refuse } from "../services/act";
import { stallionDesk } from "../services/stallion-desk";

const FIRST_YEAR = 1950, LAST_YEAR = 2100, MOST_PLACES = 10_000;
const FAILED = "That didn't save. Check what you typed and try again.";
const done = (message: string): Result => { revalidatePath("/breeding", "layout"); revalidatePath("/stallions", "layout"); return { ok: true, message }; };

/** One season: its fees, places and guarantee. Saving a year that is already there changes it. */
export async function saveSeason(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), sb = await stallionDesk(animal);
  if (!sb) return refuse("Only the stallion's side can change his seasons.");
  const year = whole(f, "season_year", FIRST_YEAR, LAST_YEAR), places = whole(f, "places", 0, MOST_PLACES);
  const fees = { fee_cents: cents(f, "fee"), booking_fee_cents: cents(f, "booking_fee"), chute_fee_cents: cents(f, "chute_fee") };
  if (!year) return refuse("Type the season's year.");
  if (Number.isNaN(places)) return refuse("Places should be a whole number, or blank for no limit.");
  if (Object.values(fees).some((v) => Number.isNaN(v))) return refuse("Fees should be dollars, like 2500.");
  const row = { ...fees, places, live_foal: ticked(f, "live_foal"), is_open: ticked(f, "is_open"), note: text(f, "note", TEXT.note) };
  const { error } = await sb.from("stallion_seasons").upsert({ animal_id: animal, season_year: year, ...row }, { onConflict: "animal_id,season_year" });
  return error ? refuse(FAILED) : done(`The ${year} season is saved.`);
}
export async function removeSeason(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), season = id(f, "season"), sb = await stallionDesk(animal);
  if (!sb || !season) return refuse("Only the stallion's side can change his seasons.");
  const { error } = await sb.from("stallion_seasons").delete().eq("id", season).eq("animal_id", animal);
  return error ? refuse(FAILED) : done("Season removed. Bookings already made stay.");
}

export async function saveRight(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), sb = await stallionDesk(animal);
  if (!sb) return refuse("Only the stallion's side can write down breeding rights.");
  const holder = text(f, "holder_name", TEXT.name), a_year = whole(f, "a_year", 1, 500), from_year = whole(f, "from_year", FIRST_YEAR, LAST_YEAR), to_year = whole(f, "to_year", FIRST_YEAR, LAST_YEAR);
  if (!holder || !a_year || !from_year || Number.isNaN(to_year) || (to_year && to_year < from_year)) return refuse("Add who holds it, how many mares a year, and the first year.");
  const { error } = await sb.from("breeding_rights").insert({ stallion_animal_id: animal, holder_name: holder, a_year, from_year, to_year, note: text(f, "note", TEXT.note) });
  return error ? refuse(FAILED) : done(`${holder}'s breeding right is saved.`);
}
export async function removeRight(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), right = id(f, "right"), sb = await stallionDesk(animal);
  if (!sb || !right) return refuse("Only the stallion's side can change breeding rights.");
  const { error } = await sb.from("breeding_rights").delete().eq("id", right).eq("stallion_animal_id", animal);
  return error ? refuse(FAILED) : done("Breeding right removed.");
}
/** Counts one of his breedings against a breeding right, or takes it off again. */
export async function countOnRight(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), booking = id(f, "booking"), sb = await stallionDesk(animal);
  if (!sb || !booking) return refuse("Only the stallion's side can change this.");
  const { data, error } = await sb.from("breedings").update({ breeding_right_id: id(f, "right") }).eq("id", booking).eq("stallion_animal_id", animal).select("id");
  return error || !data?.length ? refuse(FAILED) : done("Saved.");
}
