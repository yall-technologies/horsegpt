"use server";
import { cents, id, say, text, ticked, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function saveShop(_: FormResult, form: FormData): Promise<FormResult> {
  const shipRaw = text(form, "ship_price");
  const freeRaw = text(form, "free_from");
  const ship = shipRaw ? cents(form, "ship_price") : 0;
  const free = freeRaw ? cents(form, "free_from") : 0;
  if (ship === null || free === null) return say(false, "Check the shipping prices. Type them in dollars, like 8.50.");
  const shop = id(form, "shop");
  const r = await change("shop_save", {
    p: {
      ...(shop ? { id: shop } : {}), profile_id: id(form, "profile_id") ?? "", name: text(form, "name", TEXT.line), about: text(form, "about", TEXT.page), logo_path: text(form, "logo_path", TEXT.long),
      pickup: ticked(form, "pickup"), ships: ticked(form, "ships"), pickup_note: text(form, "pickup_note", TEXT.long), ship_cents: ship, free_ship_cents: free,
      how_to_pay: text(form, "how_to_pay", TEXT.long), returns_note: text(form, "returns_note", TEXT.body), open: ticked(form, "open"),
    },
  });
  return after(r, "Your shop is saved.", "/shop/manage", "/shop", "/pos", ...(shop ? [`/shop/${shop}`] : []));
}
