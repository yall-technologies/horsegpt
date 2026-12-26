"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { FIELD } from "../config/limits";
import { centsOf, labKey } from "../domain/dna-order";

type State = { error?: string; done?: string };

/** Adds a lab, or changes its price or whether it is offered. */
export async function adminDnaPrice(_: State, form: FormData): Promise<State> {
  const label = String(form.get("label") ?? "").trim().slice(0, FIELD.name);
  const lab = String(form.get("lab") ?? "") || labKey(label);
  const cents = centsOf(String(form.get("price") ?? ""));
  const reason = String(form.get("reason") ?? "").trim().slice(0, FIELD.reason);
  if (!label || !lab) return { error: "Type the lab's name." };
  if (cents === null) return { error: "Type the price in dollars, such as 45 or 45.50." };
  const min = await readAuditReasonMin();
  if (reason.length < min) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const { error } = await (await supabaseServer()).rpc("admin_dna_price", { p_lab: lab, p_label: label, p_cents: cents, p_on: form.get("action") !== "off", p_reason: reason });
  if (error) return { error: error.code === "42501" ? "Only an admin can do that. Sign in again." : "It didn't save. Check the name and price." };
  revalidatePath("/admin/dna");
  return { done: "Saved." };
}
