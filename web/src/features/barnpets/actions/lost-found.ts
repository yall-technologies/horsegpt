"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, say, text, ticked, words, type FormResult } from "@core/forms/read";
import { isState } from "@/lib/community";
import { FIELD } from "../config/limits";

/** Puts a pet on the lost list every member can see, or takes it off when it's home. */
export async function lostOrFound(_: FormResult, f: FormData): Promise<FormResult> {
  const pet = id(f, "id"), found = ticked(f, "found"), state = text(f, "lost_state", 2);
  if (!pet) return say(false, LOST);
  const now = new Date().toISOString(), place = words(f, "lost_place", FIELD.place);
  if (!found && !place) return say(false, "Say where it was last seen.");
  const r = await saveRow("barnpets_animals", pet, found ? { found_at: now } : { lost_at: now, found_at: null, lost_place: place, lost_state: isState(state) ? state : null, lost_note: words(f, "lost_note", FIELD.note) });
  return after(r, found ? "Good news. It's off the lost list." : "It's on the lost list now. Any member can see its page and message you.", "/pets", "/pets/[id]", "/pets/lost");
}
