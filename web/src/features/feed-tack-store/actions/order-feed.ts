"use server";
import { id, LOST, say, ticked, whole, words, type FormResult } from "@core/forms/read";
import { cleanBasket } from "@features/marketplace";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

const lines = (f: FormData) => { try { return cleanBasket(JSON.parse(String(f.get("lines") ?? "[]"))); } catch { return []; } };
const seen = (f: FormData) => whole(f, "seen");
const NO_TOTAL = "The total isn't worked out yet. Try again in a moment.";

/** Orders the low feed for pickup, or on the house account. The price is the one shown on the button. */
export async function orderFeed(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), total = seen(f), list = lines(f);
  if (!shop || !list.length) return say(false, LOST);
  if (total === null) return say(false, NO_TOTAL);
  const zone = id(f, "zone");
  const p = { zone, ship_to: words(f, "ship_to", FIELD.long), account: ticked(f, "account"), seen_cents: total };
  return after(await change("shop_order_place", { p_shop: shop, p_lines: list, p }), "Order sent to your store.");
}
