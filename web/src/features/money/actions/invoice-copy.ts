"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** A new draft with the same client and lines. Answers with its id. */
export async function copyInvoice(f: FormData): Promise<(NonNullable<Result> & { id?: string }) | null> {
  const from = idIn(f, "invoice");
  if (!from) return { ok: false, message: "That invoice is gone." };
  let id: string | undefined;
  const r = await runSave("invoice copy", async (sb) => {
    const { data, error } = await sb.rpc("invoice_copy", { p_invoice: from });
    id = typeof data === "string" ? data : undefined;
    return { error, message: "New draft made." };
  });
  return r && { ...r, id };
}
