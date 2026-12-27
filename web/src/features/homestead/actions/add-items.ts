"use server";
import { after } from "@core/data/rows";
import { id, LOST, say, TEXT, text, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { putOnList } from "../services/put-on-list";

const MOST = 50;
/** Puts one thing on a list, or several at once with one on each line. */
export async function addItems(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), list = id(f, "list_id"), lines = text(f, "body", TEXT.page).split("\n").map((l) => l.trim()).filter(Boolean);
  if (!place || !list) return say(false, LOST);
  if (!lines.length) return say(false, "Type what to put on the list.");
  if (lines.length > MOST) return say(false, "That's a lot at once. Add up to 50 lines at a time.");
  return after(await putOnList(place, list, lines, { amount: lines.length === 1 ? words(f, "amount", FIELD.amount) : null, aisle: words(f, "aisle", FIELD.aisle) }), "Added.", "/homestead/lists");
}
