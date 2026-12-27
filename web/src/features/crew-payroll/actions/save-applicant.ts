"use server";
import { after, saveRow } from "@core/data/rows";
import { id, say, text, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Adds somebody who asked about a job, or changes what is written about them. */
export async function saveApplicant(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), name = text(f, "name", FIELD.name);
  if (!name) return say(false, "Type their name.");
  const r = await saveRow("crew_applicants", row, {
    ...(row ? {} : { barn_id: id(f, "barn_id") }), name, phone: words(f, "phone", FIELD.phone), email: words(f, "email", FIELD.email), for_job: words(f, "for_job", FIELD.title), notes: words(f, "notes", FIELD.long),
  });
  return after(r, "Saved.", "/crew/hiring", "/crew/hiring/[id]");
}
