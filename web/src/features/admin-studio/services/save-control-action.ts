"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function saveControlAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const key = String(f.get("key") ?? "");
  const enabled = String(f.get("enabled") ?? "") === "true";
  const value = String(f.get("value") ?? "on");
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_set_control", { p_key: key, p_enabled: enabled, p_value: value, p_reason: reason });
  if (error) return { error: "The control didn't save. Try again." };
  revalidatePath("/studio/controls");
  revalidatePath("/admin/controls");
  return { done: "Control saved." };
}
