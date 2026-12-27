"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, runDoor } from "@core/data/rows";
import { day, id, LOST, num, say, typedButBad, type FormResult } from "@core/forms/read";

/** Writes down that a turn was run, and dates the next one. */
export async function runTurn(_: FormResult, f: FormData): Promise<FormResult> {
  const water = id(f, "id"), hours = num(f, "hours");
  if (!water) return say(false, LOST);
  if (typedButBad(f, "hours", hours)) return say(false, "Type the hours as a number.");
  const r = await runDoor("hay_turn_done", { p_water: water, p_on: day(f, "on") ?? todayIn(await getTz()), p_hours: hours });
  return after(r, "The turn is in the log.", "/hay", "/hay/water");
}
