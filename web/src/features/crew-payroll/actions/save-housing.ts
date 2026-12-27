"use server";
import { after, saveRow } from "@core/data/rows";
import { day, id, say, text, whole, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Adds a room, trailer or house, or changes one. */
export async function saveHousing(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), name = text(f, "name", FIELD.name), beds = whole(f, "beds");
  if (!name) return say(false, "Type a name for it, like Bunkhouse or Trailer 2.");
  if (!beds) return say(false, "Type how many people it sleeps.");
  const r = await saveRow("crew_housing", row, { ...(row ? {} : { barn_id: id(f, "barn_id") }), name, beds, inspected_on: day(f, "inspected_on"), notes: words(f, "notes", FIELD.note) });
  return after(r, "Saved.", "/crew/housing");
}
