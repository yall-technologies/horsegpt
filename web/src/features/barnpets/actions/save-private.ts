"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, say, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** The chip, vet, feeding and habits only the pet's people and a sitter see. */
export async function savePrivate(_: FormResult, f: FormData): Promise<FormResult> {
  const pet = id(f, "pet_id"), row = id(f, "id");
  if (!pet) return say(false, LOST);
  const r = await saveRow("barnpets_private", row, {
    ...(row ? {} : { pet_id: pet }), chip_number: words(f, "chip_number", FIELD.chip), vet_name: words(f, "vet_name", FIELD.clinic), vet_phone: words(f, "vet_phone", FIELD.phone), feed_notes: words(f, "feed_notes", FIELD.keep),
    habits: words(f, "habits", FIELD.keep), emergency: words(f, "emergency", FIELD.keep), insurance: words(f, "insurance", FIELD.insurance),
  });
  return after(r, "Saved. Only your farm and a sitter you pick can see this.", "/pets/[id]");
}
