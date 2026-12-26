"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

/** Stops one partner key, or lets it back in. The database checks admin again and logs the reason. */
export async function setPartnerKeyAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const enabled = String(f.get("enabled") ?? "") === "true";
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_partner_key", { p_key: String(f.get("key") ?? ""), p_enabled: enabled, p_reason: reason });
  if (error) return { error: "That didn't save, so the key is as it was. Try again." };
  revalidatePath("/admin/open-ag");
  revalidatePath("/studio/open-ag");
  return { done: enabled ? "This key works again." : "This key is stopped." };
}
