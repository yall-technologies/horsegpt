"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

export async function stopSit(_: FormResult, f: FormData): Promise<FormResult> {
  const sit = id(f, "id");
  return sit ? after(await saveRow("barnpets_sits", sit, { stopped_at: new Date().toISOString() }), "Stopped. They can't see the sheet any more.", "/pets/sitting") : say(false, LOST);
}
