"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { claimMessageKey } from "@/lib/registry-claims-core";
import { supabaseServer } from "@core/supabase/server";

export async function decideLinkClaim(form: FormData): Promise<void> {
  const approve = form.get("decision") === "approve";
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_decide_link_claim", {
    p_claim: String(form.get("claim") ?? ""), p_approve: approve, p_note: String(form.get("note") ?? "") || null,
  });
  if (error) console.error("[claims] decide link claim:", error.message);
  revalidatePath("/admin/claims");
  redirect(`/admin/claims?msg=${error ? claimMessageKey(error.message) : approve ? "decided_yes" : "decided_no"}`);
}
