"use server";
import { change } from "../data/call";
import { headWords, id, ids, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** Ticks animals loaded or back home. No animals picked means all of them. */
export async function tickJobAction(_: FormResult, f: FormData): Promise<FormResult> {
  const job = id(f, "job"), what = text(f, "what"), on = text(f, "on") !== "no";
  if (!job || (what !== "loaded" && what !== "back")) return say(false, "That job isn't there any more.");
  return after(await change<number>("stock_job_tick", { p_job: job, p_ids: ids(f, "ids"), p_what: what, p_on: on }), (n) => `${headWords(n)} ${on ? (what === "loaded" ? "loaded" : "back home") : "unticked"}.`);
}
