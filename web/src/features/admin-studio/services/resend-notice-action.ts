"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { resendNotice } from "@features/plans-billing/server";
import { auditReason } from "./audit-reason";
import { noticeResendOff } from "./notice-resend-off";

/** Runs a failed plan, gift, ticket, lesson or barn bill notice again, and logs who asked, why and what came back. */
export async function resendNoticeAction(_: { error?: string; done?: string }, f: FormData) {
  const ok = await auditReason(f);
  if ("error" in ok) return ok;
  const off = await noticeResendOff();
  if (off) return off;
  const id = String(f.get("id") ?? "");
  const sent = await resendNotice("plans", id, String(f.get("kind") ?? ""));
  const sb = await supabaseServer();
  const log = await sb.rpc("admin_log_notice_resend", { p_event: id, p_result: sent.said, p_reason: ok.reason });
  if (log.error) return { error: "It ran, but the log entry didn't save. Reload the page to see where it stands." };
  if (!sent.ok) return { error: `It ran again and failed again: ${sent.said}.` };
  revalidatePath("/admin/dlq");
  revalidatePath("/studio/dlq");
  return { done: "Done. The notice went through this time." };
}
