"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** A new private link for one invoice. The code comes back once; only a fingerprint of it is kept. */
export async function makeLink(f: FormData): Promise<(NonNullable<Result> & { code?: string }) | null> {
  const id = idIn(f, "invoice");
  if (!id) return { ok: false, message: "That invoice is gone." };
  let code: string | undefined;
  const r = await runSave("invoice link", async (sb) => {
    const { data, error } = await sb.rpc("invoice_link_make", { p_invoice: id });
    code = typeof data === "string" ? data : undefined;
    return { error, message: "Link made. Copy it now: it is shown only once." };
  });
  return r && { ...r, code };
}
