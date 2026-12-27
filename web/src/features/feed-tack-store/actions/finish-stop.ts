"use server";
import { id, LOST, say, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

export async function finishStop(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = id(f, "stop");
  return stop ? after(await change("store_stop_done", { p_stop: stop, p_proof: words(f, "proof", FIELD.address), p_note: words(f, "note", FIELD.long) }), "Delivered. The buyer was told.") : say(false, LOST);
}
