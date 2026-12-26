"use server";
import { id, say, text, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function dealCancel(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  if (!order) return say(false, LOST);
  return after(await change("market_deal_cancel", { p_order: order, p_reason: text(form, "reason", TEXT.long) }), "The deal is called off.",
    `/market/deals/${order}`, "/market/offers", "/market/mine");
}
