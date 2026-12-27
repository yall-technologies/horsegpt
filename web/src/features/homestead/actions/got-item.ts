"use server";
import { me } from "@/lib/data/barn-team";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, say, ticked, type FormResult } from "@core/forms/read";

/** Ticks something off a list, or puts it back on. */
export async function gotItem(_: FormResult, f: FormData): Promise<FormResult> {
  const item = id(f, "id"), got = ticked(f, "got");
  return item ? after(await saveRow("homestead_items", item, got ? { got_at: new Date().toISOString(), got_by: await me() } : { got_at: null, got_by: null }), "Saved.", "/homestead/lists") : say(false, LOST);
}
