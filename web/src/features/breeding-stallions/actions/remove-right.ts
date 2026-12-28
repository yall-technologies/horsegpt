"use server";
import { NOT_SAVED, id, refuse, type Result } from "../domain/form";
import { saved } from "../services/saved";
import { stallionDesk } from "../services/stallion-desk";

/** Takes it off his desk. */
export async function removeRight(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), right = id(f, "right"), sb = await stallionDesk(animal);
  if (!sb || !right) return refuse("Only the stallion's side can change breeding rights.");
  const { error } = await sb.from("breeding_rights").delete().eq("id", right).eq("stallion_animal_id", animal);
  return error ? refuse(NOT_SAVED) : saved("Breeding right removed.");
}
