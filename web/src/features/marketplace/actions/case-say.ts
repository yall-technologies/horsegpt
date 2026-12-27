"use server";
import { id, say, text, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

/** Report a problem (open) or add to the talk about one. */
export async function caseSay(_: FormResult, form: FormData): Promise<FormResult> {
  const order = id(form, "order");
  if (!order) return say(false, LOST);
  const open = form.get("open") === "1";
  return after(await change("market_case_say", { p_order: order, p_body: text(form, "body", open ? TEXT.body : TEXT.body + TEXT.body), p_open: open }),
    open ? "Reported." : "Sent.", `/market/deals/${order}`, "/market/desk", "/market/mine");
}
