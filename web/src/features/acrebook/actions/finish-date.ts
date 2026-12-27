"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

/** A date is taken care of. One that comes every year moves to next year. */
export async function finishDate(_: FormResult, f: FormData): Promise<FormResult> {
  const on = id(f, "id");
  if (!on) return say(false, LOST);
  const r = await runDoor<string | null>("acre_date_done", { p_date: on });
  return after(r, r.ok && r.id ? "Done for this year. Next year's date is set." : "Marked done.", "/acres", "/acres/[id]");
}
