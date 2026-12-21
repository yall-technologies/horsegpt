"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function mergeUuidAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("graph_merge_uuid", {
    p_old: String(f.get("old") ?? ""),
    p_canonical: String(f.get("canonical") ?? ""),
    p_reason: reason,
  });
  if (error) return { error: "The merge didn't save. Try again." };
  revalidatePath("/studio/pathways");
  return { done: "UUID redirect saved." };
}
