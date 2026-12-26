"use server";
import { TEXT } from "../config/limits";
import { change } from "../data/call";
import { say, text, type FormResult } from "../domain/form";
import type { ListKey } from "../domain/types";
import { statusFor } from "../domain/words";
import { after } from "../services/after";

const LISTS: readonly ListKey[] = ["kind", "use", "status", "sex", "care", "cost"];
/** Adds the member's own word to one of the lists. A status also says which status it acts like. */
export async function addWordAction(_: FormResult, f: FormData): Promise<FormResult> {
  const list = LISTS.find((l) => l === text(f, "list")), word = text(f, "word", TEXT.word), acts = list === "status" ? statusFor(text(f, "acts_as"), []) : null;
  if (!list) return say(false, "Pick the list.");
  if (!word || word.includes(";")) return say(false, "Type the word, without a semicolon.");
  if (list === "status" && !acts) return say(false, "Pick what it acts like, such as Resting or Sold.");
  return after(await change("stock_word_add", { p_list: list, p_word: word, p_acts_as: acts?.status ?? null }), `Added ${word}.`);
}
