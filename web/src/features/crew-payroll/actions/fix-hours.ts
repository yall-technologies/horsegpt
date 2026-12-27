"use server";
import { zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, runDoor } from "@core/data/rows";
import { day, id, LOST, say, text, type FormResult } from "@core/forms/read";

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Corrects a wrong clock time before the yes. The worker is always told. */
export async function fixHours(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), tz = await getTz(), on = day(f, "in_day"), off = day(f, "out_day"), inAt = text(f, "in_time"), outAt = text(f, "out_time");
  if (!row) return say(false, LOST);
  if (!on || !off || !CLOCK.test(inAt) || !CLOCK.test(outAt)) return say(false, "Pick the day and the time they started and stopped.");
  const r = await runDoor("crew_hours_fix", { p_entry: row, p_in: zonedToUtc(on, inAt, tz), p_out: zonedToUtc(off, outAt, tz) }, [
    [/HG_HAS_YES/, "Take back your yes first."], [/HG_BAD_TIMES/, "The end has to come after the start, within a day, and not in the future."],
  ]);
  return after(r, "Changed. They've been told.", "/crew/hours", "/crew/mine");
}
