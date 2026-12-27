"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

export async function closeList(_: FormResult, f: FormData): Promise<FormResult> {
  const list = id(f, "id");
  return list ? after(await saveRow("homestead_lists", list, { closed_at: new Date().toISOString() }), "Put away.", "/homestead/lists") : say(false, LOST);
}
