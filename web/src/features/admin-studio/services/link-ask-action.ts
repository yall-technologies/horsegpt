"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function linkAskAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("id") ?? "");
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const proof = String(f.get("proof") ?? "").trim();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_link_ask", {
    p_id: id,
    p_roadmap: String(f.get("roadmap") ?? "").trim() || null,
    p_pr: String(f.get("pr") ?? "").trim() || null,
    p_proof: proof || null,
    p_feature: String(f.get("feature") ?? "").trim() || null,
    p_message: String(f.get("message") ?? "").trim() || null,
    p_reason: reason,
  });
  if (error) return { error: error.message.includes("does not exist") ? "Ask links aren't switched on yet." : "The link didn't save. Try again." };
  revalidatePath("/admin/asks");
  revalidatePath("/studio/asks");
  revalidatePath("/admin/proof");
  revalidatePath("/studio/proof");
  return { done: "Ask linked to its task, pull request and proof." };
}
