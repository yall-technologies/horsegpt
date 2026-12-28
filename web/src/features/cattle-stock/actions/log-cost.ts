"use server";
import { getTz } from "@core/config/tz";
import { isYmd, todayIn } from "@/lib/care-dates";
import { TEXT } from "../config/limits";
import { change } from "../data/call";
import { cents, id, ids, say, tapId, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** One bill for the animals picked or a herd. It becomes one line in Money, split evenly here. */
export async function logCostAction(_: FormResult, f: FormData): Promise<FormResult> {
  const picked = ids(f, "ids"), herd = id(f, "herd"), amount = cents(f, "amount"), kind = text(f, "kind_typed", TEXT.word) || text(f, "kind", TEXT.word), on = text(f, "day"), tap = tapId(f);
  if (!picked.length && !herd) return say(false, "Pick at least one animal or a herd.");
  if (!kind) return say(false, "Pick what the money was for.");
  if (!amount) return say(false, "Type what it cost, like 125.50.");
  return after(await change("stock_cost_add", { p_ids: picked, p_herd: herd, p: { kind, cents: amount, on_date: isYmd(on) ? on : todayIn(await getTz()), vendor: text(f, "vendor"), notes: text(f, "notes", TEXT.note) }, p_ref: tap }), "Saved here and in Money.", tap);
}
