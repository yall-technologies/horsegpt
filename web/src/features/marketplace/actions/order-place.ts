"use server";
import { cleanBasket, parseBasket } from "../domain/basket-rules";
import { id, say, seenCents, text, ticked, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function placeOrder(_: FormResult, form: FormData): Promise<FormResult> {
  const shop = id(form, "shop");
  if (!shop) return say(false, LOST);
  const lines = cleanBasket(parseBasket(String(form.get("lines") ?? "")));
  if (!lines.length) return say(false, "Your basket is empty.");
  const seen = seenCents(form, "seen");
  if (seen === null) return say(false, "The total isn't worked out yet. Try again in a moment.");
  const ship = text(form, "get") === "ship";
  const r = await change("shop_order_place", {
    p_shop: shop, p_lines: lines,
    p: { ship, ship_to: ship ? text(form, "ship_to", TEXT.long) : "", code: text(form, "code", TEXT.short), note: text(form, "note", TEXT.long), seen_cents: seen, card: ticked(form, "card") },
  });
  return after(r, "Order placed.", "/shop/orders", "/shop/manage", `/shop/${shop}`);
}
