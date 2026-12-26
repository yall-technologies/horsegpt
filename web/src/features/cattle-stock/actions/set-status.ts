"use server";
import { getTz } from "@core/config/tz";
import { isYmd, todayIn } from "@/lib/care-dates";
import { TEXT } from "../config/limits";
import { change } from "../data/call";
import { statusWords } from "../data/rules";
import { cents, forMany, headWords, ids, say, tapId, text, type FormResult } from "../domain/form";
import { statusFor } from "../domain/words";
import { after } from "../services/after";

/** Sets a status for one animal or many. Sold can carry what was paid and who bought. */
export async function statusAction(_: FormResult, f: FormData): Promise<FormResult> {
  const picked = ids(f, "ids"), on = text(f, "on"), paid = cents(f, "paid"), tap = tapId(f), anyway = f.get("sell_anyway") === "on";
  const st = statusFor(text(f, "status"), await statusWords());
  if (!picked.length) return say(false, "Pick at least one animal.");
  if (!st) return say(false, "Pick a status.");
  if (Number.isNaN(paid)) return say(false, "Type the price as dollars, like 850.");
  const day = isYmd(on) ? on : todayIn(await getTz());
  if (st.status === "sold" && (paid || text(f, "buyer"))) return after(await change<number>("stock_sold", { p_ids: picked, p_on: day, p_cents: paid, p_to: text(f, "buyer"), p_ref: tap, p_label: st.label, p_note: text(f, "note", TEXT.note), p_anyway: anyway }), (n) => `${headWords(n)} marked sold.`);
  return after(await change<number>("stock_status_set", { p_ids: picked, p_status: st.status, p_label: st.label, p_on: day, p_note: text(f, "note", TEXT.note), p_anyway: anyway }), (n) => `Status saved${forMany(n)}.`);
}
