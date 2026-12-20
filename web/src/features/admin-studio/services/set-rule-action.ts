"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function setRuleAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const key = String(f.get("key") ?? "");
  const mode = String(f.get("mode") ?? "");
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  if (mode !== "block" && mode !== "warn" && mode !== "off") return { error: "Pick block, warn or off." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_setting", { p_key: key, p_value: mode, p_reason: reason });
  if (error) return { error: "The rule didn't save. Try again." };
  revalidatePath("/admin/rules");
  revalidatePath("/studio/rules");
  return { done: "Rule saved." };
}
