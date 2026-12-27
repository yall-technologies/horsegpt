"use server";
import { cents, id, LOST, num, say, text, ticked, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { WEEK } from "@core/forms/days";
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
/** An area the store delivers to. */
export async function saveZone(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), fee = cents(f, "fee"), min = cents(f, "min");
  if (!shop) return say(false, LOST);
  if (typedButBad(f, "fee", fee) || typedButBad(f, "min", min)) return say(false, NUMBERS);
  const days = WEEK.map((_name, i) => i).filter((i) => ticked(f, `day_${i}`));
  return after(await change("store_zone_save", { p_shop: shop, p_zone: id(f, "zone"), p: { name: text(f, "name", FIELD.name), fee_cents: fee, min_cents: min, days } }), "Area saved.");
}
export async function dropZone(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), zone = id(f, "zone");
  if (!shop || !zone) return say(false, LOST);
  return after(await change("store_zone_save", { p_shop: shop, p_zone: zone, p: { name: text(f, "name", FIELD.name), gone: true } }), "Area removed.");
}
/** A place that holds stock besides the main store. */
export async function savePlace(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop");
  if (!shop) return say(false, LOST);
  return after(await change("store_place_save", { p_shop: shop, p_place: id(f, "place"), p_name: text(f, "name", FIELD.name), p_gone: ticked(f, "gone") }), ticked(f, "gone") ? "Place closed. What was there now counts as at the main store." : "Place saved.");
}
/** What only the store sees about a product. */
export async function saveItem(_: FormResult, f: FormData): Promise<FormResult> {
  const product = id(f, "product"), cost = cents(f, "cost"), low = whole(f, "low_at");
  if (!product) return say(false, LOST);
  if (typedButBad(f, "cost", cost) || typedButBad(f, "low_at", low)) return say(false, NUMBERS);
  return after(await change("store_item_save", { p_product: product, p: { taxable: ticked(f, "taxable"), vendor: words(f, "vendor", FIELD.line), cost_cents: cost, low_at: low } }), "Saved.");
}
