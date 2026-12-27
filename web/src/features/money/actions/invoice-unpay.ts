"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function dropPayment(f: FormData): Promise<Result> {
  const id = idIn(f, "payment");
  if (!id) return { ok: false, message: "That payment is gone." };
  return runSave("invoice payment back", async (sb) => {
    const { error } = await sb.rpc("invoice_pay_drop", { p_payment: id });
    return { error, message: "Payment taken back." };
  });
}
