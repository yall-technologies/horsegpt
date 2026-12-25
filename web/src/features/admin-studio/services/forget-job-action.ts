"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function forgetJobAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("job_watch_forget", { p_id: String(f.get("id") ?? ""), p_reason: reason });
  if (error || data !== true) return { error: "That didn't save. The job may be back on the timer. Open this page again to check." };
  revalidatePath("/admin/dlq");
  revalidatePath("/studio/dlq");
  return { done: "Taken off the list." };
}
