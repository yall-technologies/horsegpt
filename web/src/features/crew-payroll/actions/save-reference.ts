"use server";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, maybe, say, text, words, type FormResult } from "@core/forms/read";
import { FIELD, HIRE_AGAIN, keysOf } from "../config/limits";

/** Somebody to call about a person who asked for a job, and what they said. */
export async function saveReference(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), who = id(f, "applicant_id"), name = text(f, "name", FIELD.name);
  if (!who) return say(false, LOST);
  if (!name) return say(false, "Type the name of the person to call.");
  const r = await saveRow("crew_references", row, {
    ...(row ? {} : { applicant_id: who }), name, relation: words(f, "relation", FIELD.name), phone: words(f, "phone", FIELD.phone), called_on: day(f, "called_on"), said: words(f, "said", FIELD.note), hire_again: maybe(f, "hire_again", keysOf(HIRE_AGAIN)),
  });
  return after(r, "Saved.", "/crew/hiring/[id]");
}
