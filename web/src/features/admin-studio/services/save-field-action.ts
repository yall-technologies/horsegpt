"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

// The database explains a refused field in plain words after its code; anything else gets the general line.
function plainError(message: string): string {
  const [code = "", why] = message.split("HG_FIELD: ");
  if (why) return `${why.charAt(0).toUpperCase()}${why.slice(1)}.`;
  return code.includes("duplicate key") ? "That record type already has a field with this key." : "The field didn't save. Try again.";
}

export async function saveFieldAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("field_definition_upsert", {
    p_id: String(f.get("id") ?? "") || null,
    p_entity: String(f.get("entity") ?? ""),
    p_key: String(f.get("key") ?? ""),
    p_label: String(f.get("label") ?? ""),
    p_type: String(f.get("type") ?? "text"),
    p_scope: String(f.get("scope") ?? "public"),
    p_org: String(f.get("org") ?? "") || null,
    p_options: String(f.get("options") ?? "").split(/\r?\n/),
    p_required: f.get("required") === "on",
    p_sort: Number(f.get("sort")) || null,
    p_help: String(f.get("help") ?? "") || null,
    p_active: f.get("active") === "on",
    p_reason: reason,
  });
  if (error) return { error: plainError(error.message) };
  revalidatePath("/admin/fields");
  revalidatePath("/studio/fields");
  return { done: "Field saved." };
}
