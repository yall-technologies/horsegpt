"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function followEntity(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) return;
  const target = String(form.get("target_uuid") ?? "");
  const kind = String(form.get("target_kind") ?? "person");
  const owner = String(form.get("owner_crm_id") ?? "") || null;
  const subscribe = form.get("subscribe") === "1";
  const sb = await supabaseServer();
  await sb.rpc("lane1_follow_entity", {
    p_target: target, p_kind: kind, p_owner: owner, p_subscribe: subscribe,
  });
  if (subscribe) {
    await sb.rpc("lane1_log_contact_consent", {
      p_business: owner ?? target,
      p_version: "2026-12-21",
      p_ip_hash: "local",
      p_tcpa: form.get("sms_tx") === "1",
      p_canspam: form.get("email_ok") === "1",
      p_opt_out: true,
      p_no_resell: true,
    });
  }
  revalidatePath("/crm");
}
