"use server";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, num, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Writes a working student agreement. Its words stay the same once it's sent. */
export async function saveAgreement(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), crew = id(f, "crew_id"), from = day(f, "starts_on"), to = day(f, "ends_on"), duties = text(f, "duties", FIELD.long);
  const hours = num(f, "hours_week"), lessons = num(f, "lessons_week"), worth = cents(f, "lesson");
  if (!crew) return say(false, LOST);
  if (!from) return say(false, "Pick the day it starts.");
  if (to && to < from) return say(false, "It can't end before it starts.");
  if (!duties) return say(false, "Type what they do.");
  if (typedButBad(f, "hours_week", hours) || typedButBad(f, "lessons_week", lessons) || typedButBad(f, "lesson", worth)) return say(false, "Type the hours, the lessons and the price as numbers.");
  const r = await saveRow("crew_agreements", row, {
    ...(row ? {} : { crew_id: crew }), starts_on: from, ends_on: to, hours_week: hours, lessons_week: lessons, lesson_cents: worth, duties, gets: words(f, "gets", FIELD.long), parent_name: words(f, "parent_name", FIELD.name),
  }, [[/duplicate key/, "One agreement is still open for them. Finish or delete that one first."]]);
  return after(r, "Saved. They don't see it until you send it.", "/crew/people/[id]");
}
