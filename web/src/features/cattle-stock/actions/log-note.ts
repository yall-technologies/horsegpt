"use server";
import { TEXT } from "../config/limits";
import { change } from "../data/call";
import { ids, say, tapId, text, type FormResult } from "../domain/form";
import { after } from "../services/after";
import { BAD_DAY, dayOf } from "../data/log-target";

export async function logNoteAction(_: FormResult, f: FormData): Promise<FormResult> {
  const day = await dayOf(f), note = text(f, "note", TEXT.notes), tap = tapId(f), picked = ids(f, "ids");
  if (!picked.length) return say(false, "Pick at least one animal.");
  if (!day) return say(false, BAD_DAY);
  if (!note) return say(false, "Type what you noticed or did.");
  return after(await change<number>("stock_note_add", { p_ids: picked, p_on: day, p_note: note, p_ref: tap }), "Health note saved.", tap);
}
