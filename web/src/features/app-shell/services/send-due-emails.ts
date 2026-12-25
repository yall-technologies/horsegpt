import "server-only";
import { emailConfigured, sendNoticeEmail } from "@core/email/send";
import type { supabaseService } from "@core/supabase/service";

type Due = { id: string; email: string; title: string; body: string | null; link: string | null };
const BATCH = 50;

/** Emails the notices members asked to get by email. One the mail service refuses is not tried again; one it couldn't be reached for is. */
export async function sendDueEmails(sb: NonNullable<ReturnType<typeof supabaseService>>): Promise<number> {
  if (!emailConfigured()) return 0;
  const { data, error } = await sb.rpc("svc_email_claim", { p_limit: BATCH });
  if (error) return 0;
  const results = await Promise.all((data as Due[]).map(async (d) => {
    const r = await sendNoticeEmail({ to: d.email, title: d.title, body: d.body, link: d.link }, d.id);
    if (!r.ok && r.reason !== "bad_address") return false;
    const saved = await sb.rpc("svc_email_result", { p_id: d.id, p_result: r.ok ? "sent" : "failed" });
    if (saved.error) console.error("notice email result not saved", saved.error.code);
    return r.ok;
  }));
  return results.filter(Boolean).length;
}
