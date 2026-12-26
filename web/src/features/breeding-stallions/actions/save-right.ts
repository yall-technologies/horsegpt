"use server";
import { TEXT, YEARS } from "../config/limits";
import { NOT_SAVED, id, text, whole, refuse, type Result } from "../domain/form";
import { saved } from "../services/saved";
import { stallionDesk } from "../services/stallion-desk";

const MOST_A_YEAR = 500;
export async function saveRight(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), sb = await stallionDesk(animal);
  if (!sb) return refuse("Only the stallion's side can write down breeding rights.");
  const holder = text(f, "holder_name", TEXT.name), a_year = whole(f, "a_year", 1, MOST_A_YEAR), from_year = whole(f, "from_year", YEARS.first, YEARS.last), to_year = whole(f, "to_year", YEARS.first, YEARS.last);
  if (!holder || !a_year || !from_year || Number.isNaN(to_year) || (to_year && to_year < from_year)) return refuse("Add who holds it, how many mares a year, and the first year.");
  const { error } = await sb.from("breeding_rights").insert({ stallion_animal_id: animal, holder_name: holder, a_year, from_year, to_year, note: text(f, "note", TEXT.note) });
  return error ? refuse(NOT_SAVED) : saved(`${holder}'s breeding right is saved.`);
}
