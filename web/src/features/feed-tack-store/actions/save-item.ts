"use server";
import { cents, id, LOST, say, ticked, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

const NUMBERS = "Check the numbers and try again.";

/** What only the store sees about a product. */
export async function saveItem(_: FormResult, f: FormData): Promise<FormResult> {
  const product = id(f, "product"), cost = cents(f, "cost"), low = whole(f, "low_at");
  if (!product) return say(false, LOST);
  if (typedButBad(f, "cost", cost) || typedButBad(f, "low_at", low)) return say(false, NUMBERS);
  return after(await change("store_item_save", { p_product: product, p: { taxable: ticked(f, "taxable"), vendor: words(f, "vendor", FIELD.line), cost_cents: cost, low_at: low } }), "Saved.");
}
