"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { resendNotice } from "@features/plans-billing/server";
import { auditReason } from "./audit-reason";
import { noticeResendOff } from "./notice-resend-off";

/** Runs a failed job again. A payment notice runs now and is only ticked off when it worked; a queued job goes back in line. */
export async function replayDlqAction(_: { error?: string; done?: string }, f: FormData) {
  const ok = await auditReason(f);
  if ("error" in ok) return ok;
  const id = String(f.get("id") ?? "");
  const sb = await supabaseServer();
  const job = await sb.from("event_dlq").select("payload").eq("dlq_uuid", id).maybeSingle();
  const webhook = (job.data?.payload as { webhook_id?: string } | null)?.webhook_id;
  if (webhook) {
    const off = await noticeResendOff();
    if (off) return off;
    const row = await sb.from("webhook_events").select("event_id").eq("id", webhook).maybeSingle();
    const sent = row.data ? await resendNotice("connect", row.data.event_id) : { ok: false, said: "the notice is gone" };
    if (!sent.ok) return { error: `It ran again and failed again: ${sent.said}.` };
  }
  const { error } = await sb.rpc("graph_replay_dlq", { p_id: id, p_reason: ok.reason });
  if (error) return { error: "The replay didn't save. Try again." };
  revalidatePath("/admin/dlq");
  revalidatePath("/studio/dlq");
  return { done: webhook ? "Done. It went through this time." : "Back in line to run again." };
}
