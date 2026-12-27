"use server";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, num, pick, say, words, type FormResult } from "@core/forms/read";
import { CREDIT, FIELD, keysOf } from "../config/limits";

/** Lessons earned by working, or one taken. */
export async function saveCredit(_: FormResult, f: FormData): Promise<FormResult> {
  const crew = id(f, "crew_id"), on = day(f, "on_day"), kind = pick(f, "kind", keysOf(CREDIT)), lessons = num(f, "lessons");
  if (!crew || !kind) return say(false, LOST);
  if (!on) return say(false, "Pick the day.");
  if (!lessons) return say(false, "Type how many lessons.");
  return after(await saveRow("crew_credits", null, { crew_id: crew, on_day: on, kind, lessons, note: words(f, "note", FIELD.why) }), "Saved.", "/crew/people/[id]", "/crew/mine");
}
