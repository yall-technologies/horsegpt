"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

export async function dateDone(_: FormResult, f: FormData): Promise<FormResult> {
  const date = id(f, "id");
  return date ? after(await runDoor("home_date_done", { p_date: date }), "Done.", "/homestead", "/homestead/dates") : say(false, LOST);
}
