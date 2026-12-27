"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, say, type FormResult } from "@core/forms/read";

/** Marks a planned job done, with the days to keep animals off and to wait before cutting if the label gives any. */
export async function finishJob(_: FormResult, f: FormData): Promise<FormResult> {
  const job = id(f, "id"), keepOff = day(f, "keep_off_until"), wait = day(f, "hay_wait_until");
  if (!job) return say(false, LOST);
  const on = day(f, "on") ?? todayIn(await getTz());
  if ((keepOff && keepOff < on) || (wait && wait < on)) return say(false, "The keep-off and cutting days can't be before the job.");
  const r = await saveRow("hayfield_jobs", job, { done_on: on, ...(keepOff ? { keep_off_until: keepOff } : {}), ...(wait ? { hay_wait_until: wait } : {}) });
  return after(r, "Marked done.", "/hay", "/hay/fields/[id]");
}
