"use server";
import { id, say, whole, LOST, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function setStock(_: FormResult, form: FormData): Promise<FormResult> {
  const variant = id(form, "variant");
  const stock = whole(form, "stock");
  if (!variant) return say(false, LOST);
  if (stock === null) return say(false, "How many you have is a whole number.");
  return after(await change("shop_stock_set", { p_variant: variant, p_stock: stock }), "Stock updated.", "/shop/manage", "/pos");
}
