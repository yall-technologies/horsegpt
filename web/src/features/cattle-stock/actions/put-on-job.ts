"use server";
import { change } from "../data/call";
import { headWords, id, ids, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function putOnJobAction(_: FormResult, f: FormData): Promise<FormResult> {
  const job = id(f, "job"), picked = ids(f, "ids"), herd = id(f, "herd"), put = text(f, "way") !== "out";
  if (!job) return say(false, "That job isn't there any more.");
  if (!picked.length && !(put && herd)) return say(false, "Pick at least one animal or a herd.");
  return after(await change<number>("stock_job_put", { p_job: job, p_ids: picked, p_herd: herd, p_in: put }), (n) => (n ? `${headWords(n)} ${put ? "added" : "taken off"}.` : "Nothing changed."));
}
