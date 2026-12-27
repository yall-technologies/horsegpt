"use server";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, num, pick, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, VALUE_KIND } from "../config/limits";

const LINK = /^https:\/\/[^ ]+$/;
/** Writes down what land is worth: a sale nearby, the tax value, an appraisal or the member's own number. */
export async function saveValue(_: FormResult, f: FormData): Promise<FormResult> {
  const parcel = id(f, "parcel_id"), kind = pick(f, "kind", keysOf(VALUE_KIND)), on = day(f, "valued_on"), amount = cents(f, "amount"), acres = num(f, "acres"), link = words(f, "source_url", FIELD.url);
  if (!parcel || !kind) return say(false, LOST);
  if (!amount) return say(false, "Type the price or value, like 250,000.");
  if (!on) return say(false, "Pick the day of the sale or the value.");
  if (typedButBad(f, "acres", acres) || (kind === "sale_nearby" && !acres)) return say(false, "Type how many acres sold, so the price an acre can be worked out.");
  if (link && !LINK.test(link)) return say(false, "The link has to start with https://");
  const r = await saveRow("acrebook_values", null, { parcel_id: parcel, kind, label: text(f, "label", FIELD.line) || VALUE_KIND[kind], valued_on: on, amount_cents: amount, acres, source: words(f, "source", FIELD.line), source_url: link, notes: words(f, "notes", FIELD.note) });
  return after(r, "The value is saved.", "/acres/[id]");
}
