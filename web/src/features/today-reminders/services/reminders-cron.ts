import "server-only";
import { NextResponse } from "next/server";
import { worthRetrying } from "@core/email/core";
import { emailConfigured, sendNoticeEmail } from "@core/email/send";
import { jobAllowed } from "@core/jobs/job-allowed";
import { supabaseService } from "@core/supabase/service";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { sendNotices } from "./send-notices";

type Row = { id: string; email: string; kind: string; title: string; occurs_at: string | null };
const WHY_NOT = "The email service refused this address";

/** GET /api/cron/reminders. The database clock calls this when a reminder or a notice is waiting to be emailed. */
export async function remindersCronGet(req: Request) {
  if (!(await jobAllowed(req, "emails"))) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });

  const rules = await loadDaysheetRules();
  const { data, error } = await svc.rpc("reminders_email_batch", { p_limit: rules.cronBatch });
  if (error) return NextResponse.json({ error: "Could not read the reminder queue" }, { status: 502 });
  const rows = (data ?? []) as Row[];
  if (!emailConfigured()) return NextResponse.json({ due: rows.length, sent: 0, failed: 0, skipped: "no email key" });

  const counts = { due: rows.length, sent: 0, failed: 0, later: 0 };
  for (const r of rows) {
    const out = await sendNoticeEmail({ to: r.email, title: `Reminder: ${r.title}`, path: "/reminders" }, `reminder-${r.id}`);
    if (worthRetrying(out)) { counts.later += 1; continue; }
    counts[out.ok ? "sent" : "failed"] += 1;
    const saved = await svc.rpc("reminders_mark_sent", { p_ids: [r.id], p_error: out.ok ? null : WHY_NOT });
    if (saved.error) console.error("reminder email result not saved", saved.error.code);
  }
  return NextResponse.json({ ...counts, notices: await sendNotices(svc, rules.cronBatch) });
}
