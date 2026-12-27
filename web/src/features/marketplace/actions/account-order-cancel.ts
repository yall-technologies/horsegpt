"use server";
import { id, LOST, say, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

/** The buyer calls off an order that went on their house account, while the store hasn't started on it. */
export async function cancelAccountOrder(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  if (!order) return say(false, LOST);
  return after(await change("store_order_cancel", { p_order: order }), "Called off. The charge came off your account.", "/shop/orders", "/my-store", "/counter/orders");
}
