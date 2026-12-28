"use server";
import { WIDE } from "../config/limits";
import { change } from "../data/call";
import { headWords, say, tapId, type FormResult } from "../domain/form";
import { readWeights } from "../domain/log-lines";
import { after } from "../services/after";
import { BAD_DAY, dayOf } from "../data/log-target";

/** One weight, or a list from the chute: "id=612:5.5" lines. */
export async function logWeightAction(_: FormResult, f: FormData): Promise<FormResult> {
  const day = await dayOf(f), tap = tapId(f), rows = readWeights(f, WIDE);
  if (!day) return say(false, BAD_DAY);
  if (typeof rows === "string") return say(false, rows);
  return after(await change<number>("stock_weight_add", { p_rows: rows, p_on: day, p_ref: tap }), (n) => (n ? `Weight saved for ${headWords(n)}.` : "That was already saved."), tap);
}
