"use server";
import { revalidatePath } from "next/cache";
import { money } from "@/lib/events-core";
import { change } from "../data/call";
import { after } from "../services/after";
import { cents, id, LOST, say, TEXT, text, type FormResult } from "../domain/form";
import { isPayHow } from "../domain/requests";

export async function takePaymentAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), payer = id(f, "payer"), amount = cents(f, "amount"), how = text(f, "how");
  if (!event || !payer) return say(false, LOST);
  if (!amount) return say(false, "Type how much you took.");
  if (!isPayHow(how)) return say(false, "Pick how they paid.");
  const r = await change("office_take_payment", { p_event: event, p_payer: payer, p_cents: amount, p_how: how, p_note: text(f, "note", TEXT.long) });
  if (r.ok) revalidatePath(`/producer/events/${event}`, "layout");
  return after(r, `Took ${money(amount)}. It's in the money book too.`);
}
