"use server";
import { NOT_SAVED, id, refuse, type Result } from "../domain/form";
import { saved } from "../services/saved";
import { stallionDesk } from "../services/stallion-desk";

/** Counts one of his breedings against a breeding right, or takes it off again. */
export async function countOnRight(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), booking = id(f, "booking"), sb = await stallionDesk(animal);
  if (!sb || !booking) return refuse("Only the stallion's side can change this.");
  const { data, error } = await sb.from("breedings").update({ breeding_right_id: id(f, "right") }).eq("id", booking).eq("stallion_animal_id", animal).select("id");
  return error || !data?.length ? refuse(NOT_SAVED) : saved("She counts on that right.");
}
