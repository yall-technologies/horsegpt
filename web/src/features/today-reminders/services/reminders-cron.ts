import "server-only";
import { worthRetrying } from "@core/email/core";
import { emailConfigured, sendNoticeEmail } from "@core/email/send";
import { timedJob } from "@core/jobs/timed-job";
import { tellFollowers } from "@features/results-standings/server";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { reminderKey } from "../domain/reminder-key";
import { sendNotices } from "./send-notices";

type Row = { id: string; email: string; kind: string; title: string; due_at: string };
const WHY_NOT = "The email service refused this address";

/** Followed results become notices last: a slow or broken results check can't hold up the emails, and the next round emails what it adds. */
async function followersTold() {
  try {
    return await tellFollowers();
  } catch (e) {
    console.error("followers not told:", (e as Error).message);
    return { looked: 0, told: 0 };
  }
}

/** GET /api/cron/reminders, every 5 minutes (web/vercel.json): emails the reminders and notices that are waiting. */
export const remindersCronGet = timedJob("emails", async (svc) => {
  const rules = await loadDaysheetRules();
  const { data, error } = await svc.rpc("svc_reminder_emails", { p_limit: rules.cronBatch });
  if (error) throw new Error(`reminder queue not read: ${error.code}`);
  const rows = (data ?? []) as Row[];
  if (!emailConfigured()) return { due: rows.length, sent: 0, failed: 0, skipped: "no email key", results: await followersTold() };

  const counts = { due: rows.length, sent: 0, failed: 0, later: 0 };
  for (const r of rows) {
    const out = await sendNoticeEmail({ to: r.email, title: `Reminder: ${r.title}`, path: "/reminders", asked: r.kind === "care_due" }, reminderKey(r.id, r.due_at));
    if (worthRetrying(out)) { counts.later += 1; continue; }
    counts[out.ok ? "sent" : "failed"] += 1;
    const saved = await svc.rpc("svc_reminder_email_result", { p_id: r.id, p_due_at: r.due_at, p_error: out.ok ? null : WHY_NOT });
    if (saved.error) console.error("reminder email result not saved", saved.error.code);
  }
  const notices = await sendNotices(svc, rules.cronBatch);
  return { ...counts, notices, results: await followersTold() };
});
