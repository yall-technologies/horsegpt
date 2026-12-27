"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

/** Marks due care as done today and dates the next one when it comes back. */
export async function careDone(_: FormResult, f: FormData): Promise<FormResult> {
  const care = id(f, "id");
  return care ? after(await runDoor("pet_care_done", { p_care: care }), "Done today.", "/pets", "/pets/[id]") : say(false, LOST);
}
