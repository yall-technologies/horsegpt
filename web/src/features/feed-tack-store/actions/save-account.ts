"use server";
import { cents, day, id, LOST, num, say, text, ticked, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

export async function saveAccount(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), limit = cents(f, "limit"), terms = num(f, "terms"), until = day(f, "exempt_until");
  if (!shop) return say(false, LOST);
  if (typedButBad(f, "limit", limit) || typedButBad(f, "terms", terms) || typedButBad(f, "exempt_until", until)) return say(false, "Check the limit, the days to pay and the date.");
  const p = {
    name: text(f, "name", FIELD.line), member_id: id(f, "member"), email: words(f, "email", FIELD.line), phone: words(f, "phone", FIELD.short), address: words(f, "address", FIELD.address),
    limit_cents: limit, terms_days: terms, exempt_reason: words(f, "exempt_reason", FIELD.line), exempt_form: words(f, "exempt_form", FIELD.line), exempt_until: until, note: words(f, "note", FIELD.note), closed: ticked(f, "closed"),
  };
  return after(await change("store_account_save", { p_shop: shop, p_account: id(f, "account"), p }), "Account saved.");
}
