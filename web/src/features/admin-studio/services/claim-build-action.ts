"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function claimBuildAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("builder_claim_next", { p_reason: reason });
  if (error) {
    if (error.message.includes("one build")) return { error: "One build at a time. Finish the active story first." };
    if (error.message.includes("does not exist")) return { error: "The continuous builder isn't switched on yet." };
    return { error: "The next story didn't claim. Try again." };
  }
  revalidatePath("/admin/builder");
  revalidatePath("/studio/builder");
  revalidatePath("/admin/roadmap");
  revalidatePath("/studio/roadmap");
  return { done: "Next story claimed. Build it by its playbook." };
}
