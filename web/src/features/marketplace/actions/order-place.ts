"use server";
import { day } from "@core/forms/read";
import { cleanBasket, parseBasket } from "../domain/basket-rules";
import { zoneIn } from "../domain/basket-store-parts";
import { id, isUuid, say, seenCents, text, ticked, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function placeOrder(_: FormResult, form: FormData): Promise<FormResult> {
  const shop = id(form, "shop");
  if (!shop) return say(false, LOST);
  const lines = cleanBasket(parseBasket(String(form.get("lines") ?? "")));
  if (!lines.length) return say(false, "Your basket is empty.");
  const seen = seenCents(form, "seen");
  if (seen === null) return say(false, "The total isn't worked out yet. Try again in a moment.");
  const get = text(form, "get"), picked = zoneIn(get), zone = isUuid(picked) ? picked : null, ship = get === "ship";
  if (picked && !zone) return say(false, LOST);
  const r = await change("shop_order_place", {
    p_shop: shop, p_lines: lines,
    p: { ship, zone, on_day: zone ? day(form, "on_day") : null, account: ticked(form, "account"), ship_to: ship || zone ? text(form, "ship_to", TEXT.long) : "", code: text(form, "code", TEXT.short), note: text(form, "note", TEXT.long), seen_cents: seen, card: ticked(form, "card") },
  });
  return after(r, "Order placed.", "/shop/orders", "/shop/manage", `/shop/${shop}`, "/my-store", "/counter/orders", "/counter/delivery");
}
