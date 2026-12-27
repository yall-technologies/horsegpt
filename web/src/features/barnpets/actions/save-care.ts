"use server";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, num, pick, say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { CARE, DAYS_MOST, FIELD, keysOf, POUNDS_MOST } from "../config/limits";
import { nextDue } from "../domain/pet-days";

/** Writes down a shot, visit, medicine or weight, and when it is due again. A due day shows in Today and on the calendar. */
export async function saveCare(_: FormResult, f: FormData): Promise<FormResult> {
  const pet = id(f, "pet_id"), kind = pick(f, "kind", keysOf(CARE)), done = day(f, "done_on"), typed = day(f, "next_due_on"), every = whole(f, "every_days"), pounds = num(f, "weight_lb");
  if (!pet || !kind) return say(false, LOST);
  if (typedButBad(f, "every_days", every) || (every !== null && (every < 1 || every > DAYS_MOST))) return say(false, "Type how many days as a number, 1 or more.");
  if (typedButBad(f, "weight_lb", pounds) || (pounds !== null && pounds > POUNDS_MOST)) return say(false, "Type the weight in pounds.");
  if (kind === "weight" && pounds === null) return say(false, "Type the weight in pounds.");
  const next = nextDue(typed, done, every);
  if (!done && !next) return say(false, "Pick the day it was done, or the day it's due.");
  if (done && next && next <= done) return say(false, "The next day has to be after the day it was done.");
  const r = await saveRow("barnpets_care", null, {
    pet_id: pet, kind, title: text(f, "title", FIELD.title) || CARE[kind], done_on: done, next_due_on: next, every_days: every, dose: words(f, "dose", FIELD.dose), weight_lb: pounds, clinic: words(f, "clinic", FIELD.clinic), notes: words(f, "notes", FIELD.note), tz: await getTz(),
  });
  return after(r, next ? "Saved. It shows in Today when it's due." : "Saved.", "/pets", "/pets/[id]");
}
