"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, pick, say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { isState } from "@core/config/states";
import { FIELD, FOSTER, keysOf, SPACES_MOST } from "../config/limits";

export async function saveFoster(_: FormResult, f: FormData): Promise<FormResult> {
  const name = text(f, "name", FIELD.name), status = pick(f, "status", keysOf(FOSTER)), spaces = whole(f, "spaces"), state = text(f, "state");
  if (!status) return say(false, LOST);
  if (!name) return say(false, "Type their name.");
  if (typedButBad(f, "spaces", spaces) || (spaces ?? 0) > SPACES_MOST) return say(false, "Type how many horses they can take as a number.");
  return after(await saveRow("safehaven_fosters", id(f, "id"), {
    name, status, spaces, state: isState(state) ? state : null, city: words(f, "city", FIELD.city), phone: words(f, "phone", FIELD.phone), email: words(f, "email", FIELD.email), notes: words(f, "notes", FIELD.foster), farm_id: id(f, "farm_id"),
  }), "Saved.", "/rescue/office/fosters", "/rescue/office/[id]");
}
