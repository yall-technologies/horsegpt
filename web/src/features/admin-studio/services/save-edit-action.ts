"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function saveEditAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_save_edit", {
    p_feature: String(f.get("feature") ?? "").trim(),
    p_reason: reason,
    p_message: String(f.get("message") ?? "").trim(),
    p_roadmap: String(f.get("roadmap") ?? "").trim() || null,
  });
  if (error) return { error: error.message.includes("does not exist") ? "The edit registry isn't switched on yet." : "The edit id didn't save. Try again." };
  revalidatePath("/admin/registry");
  revalidatePath("/studio/registry");
  return { done: "Edit id saved." };
}
