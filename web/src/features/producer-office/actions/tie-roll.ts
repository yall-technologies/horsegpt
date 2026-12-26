"use server";
import { change } from "../data/call";
import { id, LOST, num, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

/** A fair roll for who takes the prize when a place is tied. */
export async function tieRollAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const cls = id(f, "class"), division = text(f, "division"), place = num(f, "place");
  if (!cls || !division || !place) return said(false, LOST);
  return after(await change("class_tie_roll", { p_class: cls, p_division: division, p_place: place }), "Rolled. The money is still shared.", id(f, "event"));
}
