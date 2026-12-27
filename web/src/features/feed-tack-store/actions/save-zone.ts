"use server";
import { cents, id, LOST, say, text, ticked, typedButBad, type FormResult } from "@core/forms/read";
import { WEEK } from "@core/forms/days";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

const NUMBERS = "Check the numbers and try again.";

/** An area the store delivers to. */
export async function saveZone(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), fee = cents(f, "fee"), min = cents(f, "min");
  if (!shop) return say(false, LOST);
  if (typedButBad(f, "fee", fee) || typedButBad(f, "min", min)) return say(false, NUMBERS);
  const days = WEEK.map((_name, i) => i).filter((i) => ticked(f, `day_${i}`));
  return after(await change("store_zone_save", { p_shop: shop, p_zone: id(f, "zone"), p: { name: text(f, "name", FIELD.name), fee_cents: fee, min_cents: min, days } }), "Area saved.");
}
