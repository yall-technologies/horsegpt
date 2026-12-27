"use server";
import { cancelInvoice } from "@/lib/data/invoices";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** Deletes a draft, or cancels a sent invoice that has no money on it. */
export async function removeInvoice(f: FormData): Promise<Result> {
  const id = idIn(f, "invoice");
  if (!id) return { ok: false, message: "That invoice is gone." };
  return runSave("invoice cancel", async (sb) => {
    const { data, error } = await sb.from("client_invoices").select("status,invoice_payments(id)").eq("id", id).maybeSingle();
    const row = data as { status: string; invoice_payments: { id: string }[] } | null;
    if (error || !row) return { error: error ?? { message: "HG_NOT_FOUND: that invoice is gone" }, message: "" };
    if (row.invoice_payments.length) return { error: { message: "HG_HAS_MONEY: take back the payments on it first" }, message: "" };
    const r = await cancelInvoice(id, row.status === "draft");
    return { error: r.ok ? null : { message: r.error }, message: row.status === "draft" ? "Draft deleted." : "Invoice cancelled. The client no longer owes it." };
  });
}
