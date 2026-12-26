"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { logContactConsent } from "../services/log-consent";

const FOLLOW_WORDS = "2026-12-21"; // the day the follow form's yes boxes were last reworded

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
    await logContactConsent({ member: me.userId, business: owner ?? target, texts: form.get("sms_tx") === "1", emails: form.get("email_ok") === "1", words: FOLLOW_WORDS });
  }
  revalidatePath("/crm");
}
