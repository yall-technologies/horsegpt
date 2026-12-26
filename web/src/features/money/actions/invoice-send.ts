"use server";
import { dayIn, idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function sendDraft(f: FormData): Promise<Result> {
  const id = idIn(f, "invoice");
  if (!id) return { ok: false, message: "That invoice is gone." };
  return runSave("invoice send", async (sb) => {
    const { error } = await sb.rpc("invoice_send", { p_invoice: id, p_due_on: dayIn(f, "due") });
    return { error, message: "Sent." };
  });
}
