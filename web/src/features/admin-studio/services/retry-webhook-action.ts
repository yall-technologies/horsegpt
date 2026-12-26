"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { resendNotice } from "@features/plans-billing/server";
import { auditReason } from "./audit-reason";
import { noticeResendOff } from "./notice-resend-off";

/** Logs the reason, then really runs the failed payment notice again and says what happened. */
export async function retryWebhookAction(_: { error?: string; done?: string }, f: FormData) {
  const ok = await auditReason(f);
  if ("error" in ok) return ok;
  const off = await noticeResendOff();
  if (off) return off;
  const id = String(f.get("id") ?? "");
  const sb = await supabaseServer();
  const row = await sb.from("webhook_events").select("event_id").eq("id", id).maybeSingle();
  const { error } = await sb.rpc("studio_retry_webhook", { p_id: id, p_reason: ok.reason });
  if (error || !row.data) return { error: "The retry didn't save. Try again." };
  const sent = await resendNotice("connect", row.data.event_id);
  revalidatePath("/admin/rules");
  revalidatePath("/studio/rules");
  return sent.ok ? { done: "Done. The notice went through this time." } : { error: `It ran again and failed again: ${sent.said}.` };
}
