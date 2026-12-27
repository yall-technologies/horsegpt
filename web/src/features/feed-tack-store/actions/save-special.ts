"use server";
import { cents, day, id, LOST, maybe, say, text, ticked, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

const PAID = ["cash", "check", "card", "other"] as const, TILL = ["cash", "check", "other", "account"] as const;

/** Something ordered in for one buyer, with the deposit they paid. */
export async function saveSpecial(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), price = cents(f, "price"), deposit = cents(f, "deposit"), qty = whole(f, "qty"), due = day(f, "due_on");
  if (!shop) return say(false, LOST);
  if (price === null || typedButBad(f, "qty", qty)) return say(false, "Check the price and how many.");
  if (typedButBad(f, "deposit", deposit) || typedButBad(f, "due_on", due)) return say(false, "Check the deposit and the day.");
  const p = {
    account: id(f, "account"), buyer: text(f, "buyer", FIELD.line), phone: words(f, "phone", FIELD.short), what: text(f, "what", FIELD.line), qty: qty ?? 1, price_cents: price, taxable: ticked(f, "taxable"),
    deposit_cents: deposit ?? 0, deposit_how: maybe(f, "deposit_how", PAID), vendor: words(f, "vendor", FIELD.line), due_on: due, note: words(f, "note", FIELD.long),
  };
  return after(await change("store_special_save", { p_shop: shop, p_special: id(f, "special"), p }), "Special order saved.");
}
