"use server";
import { id, say, text, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function moveOrder(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  const to = text(form, "to");
  if (!order || (to !== "ready" && to !== "sent")) return say(false, LOST);
  const r = await change("shop_order_move", { p_order: order, p_to: to, p_carrier: text(form, "carrier", TEXT.short), p_tracking: text(form, "tracking", TEXT.line) });
  return after(r, "The buyer has been told.", "/shop/manage", "/shop/orders");
}
