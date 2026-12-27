"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, num, say, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** A meter reading. */
export async function saveReading(_: FormResult, f: FormData): Promise<FormResult> {
  const water = id(f, "id"), reading = num(f, "reading");
  if (!water) return say(false, LOST);
  if (reading === null) return say(false, "Type the reading as a number.");
  const r = await saveRow("hayfield_water_logs", null, { water_id: water, on_date: day(f, "on") ?? todayIn(await getTz()), reading, notes: words(f, "notes", FIELD.rate) });
  return after(r, "The reading is in the log.", "/hay/water");
}
