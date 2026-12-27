"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function remindClient(f: FormData): Promise<Result> {
  const id = idIn(f, "invoice");
  if (!id) return { ok: false, message: "That invoice is gone." };
  return runSave("invoice remind", async (sb) => {
    const { error } = await sb.rpc("invoice_remind", { p_invoice: id });
    return { error, message: "Reminder sent." };
  });
}
