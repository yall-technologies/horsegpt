"use server";
import { change } from "../data/call";
import { headWords, id, ids, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function putInHerdAction(_: FormResult, f: FormData): Promise<FormResult> {
  const herd = id(f, "herd"), picked = ids(f, "ids"), put = text(f, "way") !== "out";
  if (!herd) return say(false, "Pick the herd.");
  if (!picked.length) return say(false, "Pick at least one animal.");
  return after(await change<number>("stock_herd_put", { p_herd: herd, p_ids: picked, p_in: put }), (n) => (n ? `${headWords(n)} ${put ? "put in" : "taken out"}.` : put ? "They were already in it." : "They weren't in it."));
}
