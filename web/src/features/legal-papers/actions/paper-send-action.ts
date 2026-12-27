"use server";
import { BOXES } from "../config/limits";
import { change } from "../data/call";
import { id as idIn, LOST, say, text, wordsMark, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** Sends a finished paper to one member to read and sign. */
export async function paperSendAction(_: FormResult, f: FormData): Promise<FormResult> {
  const paper = idIn(f, "paper"), words = wordsMark(f), handle = text(f, "person_handle", BOXES.name);
  if (!paper || !words) return say(false, LOST);
  if (!handle) return say(false, "Search for the member and tap their name.");
  return after(await change("paper_send", { p_paper: paper, p_handle: handle, p_words: words }), "Sent. You both sign on this page.");
}
