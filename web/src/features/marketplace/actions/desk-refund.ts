"use server";
import { id, say, text, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function deskRefund(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  if (!order) return say(false, LOST);
  const r = await change<string>("tradingpost_refund", { p_order: order, p_reason: text(form, "reason", TEXT.body) });
  return after(r, r.ok && r.id === "send" ? "Refund decided. Send the money back from the card account." : "Refunded.", "/market/desk", `/market/deals/${order}`);
}
