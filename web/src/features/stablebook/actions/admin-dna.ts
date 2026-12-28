"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { FIELD } from "../config/limits";
import { isResult } from "../domain/dna-order";

type State = { error?: string; done?: string };

/** Staff move a DNA test along. The database checks admin, writes the audit log and tells the member. */
export async function adminDna(_: State, form: FormData): Promise<State> {
  const order = String(form.get("order") ?? "");
  const step = String(form.get("action") ?? "");
  const result = String(form.get("result") ?? "");
  const reason = String(form.get("reason") ?? "").trim().slice(0, FIELD.reason);
  if (!ownRef(order)) return { error: "Reload the page and try again." };
  if (step === "result" && !isResult(result)) return { error: "Pick what the lab found." };
  const min = await readAuditReasonMin();
  if (reason.length < min) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const { error } = await (await supabaseServer()).rpc("admin_dna_order", { p_order: order, p_step: step, p_lab_number: String(form.get("lab_number") ?? ""), p_note: String(form.get("note") ?? ""), p_result: step === "result" ? result : null, p_reason: reason });
  if (error) return { error: error.code === "42501" ? "Only an admin can do that. Sign in again." : "That step isn't open now. Reload the page to see where it stands." };
  revalidatePath("/admin/dna");
  return { done: "Saved, and the member was told." };
}
