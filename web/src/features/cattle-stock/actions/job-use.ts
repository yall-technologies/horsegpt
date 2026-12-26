"use server";
import { getTz } from "@core/config/tz";
import { isYmd, todayIn } from "@/lib/care-dates";
import { TEXT, WIDE } from "../config/limits";
import { change } from "../data/call";
import { headWords, id, ids, say, tapId, text, whole, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function jobUseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const job = id(f, "job"), runs = whole(f, "runs", 1, WIDE.runs), day = text(f, "day"), today = todayIn(await getTz()), tap = tapId(f);
  if (!job) return say(false, "That job isn't there any more.");
  if (!runs) return say(false, `Runs is a number from 1 to ${WIDE.runs}.`);
  if (day && (!isYmd(day) || day > today)) return say(false, "Pick today or a day before it.");
  return after(await change<number>("stock_job_use", { p_job: job, p_ids: ids(f, "ids"), p: { used_on: day || today, runs, what: text(f, "what", TEXT.name) }, p_ref: tap }), (n) => `Logged for ${headWords(n)}.`, tap);
}
