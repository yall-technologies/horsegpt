"use server";
import { id, LOST, num, say, text, typedButBad, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

const NUMBERS = "Check the numbers and try again.";

/** The store's tax rate, days to pay, statement day and receipt words. Saving it once opens the counter. */
export async function saveSetup(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), tax = num(f, "tax"), terms = num(f, "terms"), day = num(f, "statement_day");
  if (!shop) return say(false, LOST);
  if (typedButBad(f, "tax", tax) || typedButBad(f, "terms", terms) || typedButBad(f, "statement_day", day)) return say(false, NUMBERS);
  return after(await change("store_setup_save", { p_shop: shop, p: { tax_percent: tax, terms_days: terms, statement_day: day, receipt_note: text(f, "note", FIELD.address) } }), "Your counter is set up.");
}
