"use server";
import { INVOICE } from "../config/invoice-limits";
import { centsIn, dayIn, idIn, oneOf, text, type Result } from "../domain/form";
import { PAID_HOW_KEYS } from "../domain/line";
import { runSave } from "../services/run-save";

export async function addPayment(f: FormData): Promise<Result> {
  const id = idIn(f, "invoice");
  const cents = centsIn(f, "amount");
  const day = dayIn(f, "day");
  if (!id) return { ok: false, message: "That invoice is gone." };
  if (!cents) return { ok: false, message: "Type the amount that came in, like 250 or 250.00." };
  if (!day) return { ok: false, message: "Pick the day the money came in." };
  return runSave("invoice payment", async (sb) => {
    const { data, error } = await sb.rpc("invoice_pay_add", {
      p_invoice: id, p_amount_cents: cents, p_paid_on: day, p_paid_how: oneOf(f, "how", PAID_HOW_KEYS) ?? "other", p_note: text(f, "note", INVOICE.payNote) || null,
    });
    return { error, message: Number(data) === 0 ? "Payment written down. The invoice is paid." : "Payment written down." };
  });
}
