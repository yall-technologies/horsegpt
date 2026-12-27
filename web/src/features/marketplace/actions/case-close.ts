"use server";
import { id, say, text, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function caseClose(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  if (!order) return say(false, LOST);
  return after(await change("market_case_close", { p_order: order, p_words: text(form, "words", TEXT.body) }), "Closed. Both sides were told.",
    "/market/desk", `/market/deals/${order}`);
}
