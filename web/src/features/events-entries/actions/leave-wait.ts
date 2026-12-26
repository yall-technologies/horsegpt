"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { entryPages, id, LOST, say, slug, type FormResult } from "../domain/form";

export async function leaveWaitAction(_: FormResult, f: FormData): Promise<FormResult> {
  const w = id(f, "id");
  return w ? after(await change("waitlist_leave", { p_id: w }), "You're off the waiting list.", ...entryPages(slug(f))) : say(false, LOST);
}
