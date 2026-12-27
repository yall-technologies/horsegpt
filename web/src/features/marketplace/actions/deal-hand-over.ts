"use server";
import { id, say, LOST, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function dealHandOver(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  if (!order) return say(false, LOST);
  return after(await change("market_hand_over", { p_order: order }), "Sent. The buyer has to accept it.", `/market/deals/${order}`);
}
