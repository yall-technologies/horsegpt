"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function setSwitchAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const key = String(f.get("key") ?? "");
  const enabled = String(f.get("enabled") ?? "") === "true";
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_flag", { p_key: key, p_enabled: enabled, p_note: reason });
  if (error?.message.includes("HG_NOT_READY")) return { error: `This can't be switched on yet: ${error.message.replace(/^.*HG_NOT_READY:\s*/, "")}.` };
  if (error) return { error: "The switch didn't save. Try again." };
  revalidatePath("/admin/switches");
  revalidatePath("/studio/switches");
  return { done: "Switch saved." };
}
