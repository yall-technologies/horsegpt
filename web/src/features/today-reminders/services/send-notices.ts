import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { worthRetrying } from "@core/email/core";
import { sendNoticeEmail } from "@core/email/send";

type Notice = { id: string; email: string; title: string; body: string | null; link: string | null };

/** Emails the notices members chose to get by email. One the email service can't take right now stays waiting for the next run. */
export async function sendNotices(svc: NonNullable<ReturnType<typeof supabaseService>>, limit: number, stopAt: number) {
  const counts = { due: 0, sent: 0, failed: 0, later: 0 };
  const { data, error } = await svc.rpc("svc_notice_emails", { p_limit: limit });
  if (error) { console.error("notice emails not read", error.code); return counts; }
  for (const n of data as Notice[]) {
    counts.due += 1;
    if (Date.now() > stopAt) { counts.later += 1; continue; }
    const r = await sendNoticeEmail({ to: n.email, title: n.title, body: n.body, path: n.link }, `notice-${n.id}`);
    if (worthRetrying(r)) { counts.later += 1; continue; }
    counts[r.ok ? "sent" : "failed"] += 1;
    const saved = await svc.rpc("svc_notice_email_result", { p_ids: [n.id], p_sent: r.ok });
    if (saved.error) console.error("notice email result not saved", saved.error.code);
  }
  return counts;
}
