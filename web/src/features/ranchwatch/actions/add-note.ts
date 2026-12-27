"use server";
import { me } from "@/lib/data/barn-team";
import { after, saveRow } from "@core/data/rows";
import { id, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Something to check that no device reported, like a fence that's down. */
export async function addNote(_: FormResult, f: FormData): Promise<FormResult> {
  const title = text(f, "title", FIELD.title);
  if (!title) return say(false, "Say what needs a look.");
  return after(await saveRow("ranchwatch_alerts", null, { owner_id: await me(), title, farm_id: id(f, "farm_id") }), "It's on the list.", "/ranch/watch");
}
