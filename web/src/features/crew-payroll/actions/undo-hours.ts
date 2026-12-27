"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

/** Takes back the yes on one stretch of hours that isn't paid yet. */
export async function undoHours(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id");
  if (!row) return say(false, LOST);
  return after(await runDoor("crew_hours_undo", { p_entry: row }, [[/HG_NOT_FOUND/, "Those hours are paid already, or gone."]]), "Taken back.", "/crew/hours", "/crew", "/crew/pay-run");
}
