"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

export async function renamePerson(_: FormResult, f: FormData): Promise<FormResult> {
  const person = id(f, "id"), name = text(f, "name", FIELD.name);
  if (!person) return say(false, LOST);
  return name ? after(await saveRow("homestead_people", person, { name }), "Saved.", "/homestead/people") : say(false, "Type their name.");
}
