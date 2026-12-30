"use server";
import { id, say, LOST, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

/** "It's sorted" from the one who reported it, or "ask HorseGPT" once both had time to talk. */
export async function caseMove(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  if (!order) return say(false, LOST);
  const sorted = form.get("sorted") === "1";
  return after(await change("market_case_move", { p_order: order, p_sorted: sorted }),
    sorted ? "Marked sorted." : "HorseGPT has been asked.", `/market/deals/${order}`, "/market/desk");
}
