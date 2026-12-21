"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function saveFieldAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("field_definition_save", {
    p_entity: String(f.get("entity") ?? ""),
    p_key: String(f.get("key") ?? ""),
    p_label: String(f.get("label") ?? ""),
    p_type: String(f.get("type") ?? "text"),
    p_scope: String(f.get("scope") ?? "public"),
    p_org: String(f.get("org") ?? "") || null,
    p_reason: reason,
  });
  if (error) return { error: "The field didn't save. Try again." };
  revalidatePath("/admin/fields");
  revalidatePath("/studio/fields");
  return { done: "Field saved." };
}
