"use server";
import { id, say, whole, LOST, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function setReorder(_: FormResult, form: FormData): Promise<FormResult> {
  const product = id(form, "product");
  if (!product) return say(false, LOST);
  const days = whole(form, "days") ?? 0;
  const r = await change("shop_reorder_set", { p_product: product, p_days: days });
  return after(r, days ? "We'll remind you." : "Reminder turned off.", `/shop/product/${product}`);
}
