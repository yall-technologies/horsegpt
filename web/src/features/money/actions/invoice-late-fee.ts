"use server";
import { centsIn, idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function addLateFee(f: FormData): Promise<Result> {
  const id = idIn(f, "invoice");
  const cents = centsIn(f, "amount");
  if (!id) return { ok: false, message: "That invoice is gone." };
  if (!cents) return { ok: false, message: "Type the late fee as an amount, like 25." };
  return runSave("invoice late fee", async (sb) => {
    const { error } = await sb.rpc("invoice_late_fee", { p_invoice: id, p_cents: cents });
    return { error, message: "Late fee added." };
  });
}
