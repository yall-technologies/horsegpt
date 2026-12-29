"use server";
import { id, say, text, LOST, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function dealStep(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  if (!order) return say(false, LOST);
  return after(await change("market_deal_step", { p_order: order, p_step: text(form, "step") }), "Your step is marked.",
    `/market/deals/${order}`, "/market/offers", "/market/mine");
}
