"use server";
import { change } from "../data/call";
import { LOST, TEXT, cents, id, isUuid, said, text, type OfficeResult } from "../domain/form";
import { PAY_METHODS } from "../domain/pay-lines";
import { after } from "../services/after";

/** Write down money handed to one person. The same `client` id twice saves one record. */
export async function payHandAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const event = id(f, "event"), payee = text(f, "payee", TEXT.long), client = f.get("client");
  if (!event || !payee || !isUuid(client)) return said(false, LOST);
  const amount = cents(f, "amount");
  if (amount == null || amount <= 0) return said(false, "Type the amount in dollars, like 125.50.");
  const method = PAY_METHODS.find(([k]) => k === f.get("method"))?.[0];
  if (!method) return said(false, "Pick check, cash or other.");
  const result = await change("payout_pay", { p_event: event, p_payee: payee, p_cents: amount, p_method: method, p_check_no: text(f, "check_no", TEXT.short / 2) || null, p_client: client });
  return after(result, "Saved what you handed over.", event);
}
