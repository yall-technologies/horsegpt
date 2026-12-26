"use server";
import { TEXT } from "../config/limits";
import { change } from "../data/call";
import { id, ids, say, tapId, text, type FormResult } from "../domain/form";
import { after } from "../services/after";
import { BAD_DAY, dayOf } from "../data/log-target";

/** A head check: who was seen, and a note for each one with a problem ("note-<id>"). */
export async function logCheckAction(_: FormResult, f: FormData): Promise<FormResult> {
  const herd = id(f, "herd"), day = await dayOf(f), tap = tapId(f), seen = ids(f, "seen");
  if (!herd) return say(false, "Pick the herd.");
  if (!day) return say(false, BAD_DAY);
  const problems = ids(f, "problem").map((x) => ({ id: x, note: text(f, `note-${x}`, TEXT.body) }));
  return after(await change("stock_check_add", { p_herd: herd, p_seen: seen, p_problems: problems, p_on: day, p_notes: text(f, "notes", TEXT.body), p_ref: tap }), "Check saved.");
}
