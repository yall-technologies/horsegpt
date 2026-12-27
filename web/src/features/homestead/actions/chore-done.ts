"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

export async function choreDone(_: FormResult, f: FormData): Promise<FormResult> {
  const chore = id(f, "id");
  if (!chore) return say(false, LOST);
  const r = await runDoor<string>("home_chore_done", { p_chore: chore });
  return after(r, r.ok && r.id === "waiting" ? "Done. It pays once it's checked." : "Done.", "/homestead", "/homestead/chores");
}
