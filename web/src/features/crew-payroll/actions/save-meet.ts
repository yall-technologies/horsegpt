"use server";
import { zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Sets, moves or clears an interview. It shows in Today and on the calendar. */
export async function saveMeet(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), on = day(f, "meet_day"), at = text(f, "meet_time");
  if (!row) return say(false, LOST);
  if (typedButBad(f, "meet_day", on) || (on && !CLOCK.test(at)) || (!on && at)) return say(false, "Pick the day and the time.");
  const r = await saveRow("crew_applicants", row, { meet_at: on ? zonedToUtc(on, at, await getTz()) : null, meet_where: on ? words(f, "meet_where", FIELD.line) : null });
  return after(r, on ? "Saved. It's in Today and on your calendar." : "The interview is cleared.", "/crew/hiring", "/crew/hiring/[id]");
}
