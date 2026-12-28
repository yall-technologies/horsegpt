import "server-only";
import { worthRetrying } from "@core/email/core";
import { emailConfigured, sendNoticeEmail } from "@core/email/send";
import { timedJob } from "@core/jobs/timed-job";
import { remindDirectory } from "@features/directory-services/server";
import { raceTick } from "@features/racing-fan/server";
import { tellFollowers } from "@features/results-standings/server";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { reminderKey } from "../domain/reminder-key";
import { sendLaterRound } from "./send-later-round";
import { sendNotices } from "./send-notices";

type Row = { id: string; email: string; kind: string; title: string; due_at: string };
// No new email is started after this long, so the round ends inside its 300 seconds. The rest wait for the next round.
const STOP_AFTER_MS = 200_000;
const WHY_NOT = "The email service refused this address";

/** Followed results become notices last, so waiting emails never wait for them. The next round emails the new ones. */
async function followersTold() {
  try {
    return await tellFollowers();
  } catch (e) {
    console.error("followers not told:", (e as Error).message);
    return { looked: 0, told: 0 };
  }
}

/** The directory's own reminders go last too: "time to book again" and "a paper runs out", each told once. */
async function directoryTold(svc: Parameters<typeof remindDirectory>[0]) {
  const told = await remindDirectory(svc).catch(() => null);
  if (told === null) console.error("directory reminders not sent");
  return told;
}

/** Messages set for later go first and on their own: they are due now, and trouble with emails never holds them up. */
async function laterSent(svc: Parameters<typeof sendLaterRound>[0]) {
  try {
    return await sendLaterRound(svc);
  } catch (e) {
    console.error((e as Error).message);
    return null;
  }
}

/** Races last: notices just before post time. A problem here never stops the emails. */
async function racesTold() {
  return await raceTick().catch((e) => {
    console.error("races not told:", (e as Error).message);
    return { ok: false };
  });
}

/** GET /api/cron/reminders, every 5 minutes (web/vercel.json): sends the messages set for later, then emails the reminders and notices that are waiting. */
export const remindersCronGet = timedJob("emails", async (svc) => {
  const later = await laterSent(svc);
  // Emails begin with the first round that can send. What was already waiting then stays in the app.
  const begun = await svc.rpc("svc_email_begin", { p_ready: emailConfigured() });
  if (begun.error) throw new Error(`email start not saved: ${begun.error.code}`);
  const rules = await loadDaysheetRules();
  const { data, error } = await svc.rpc("svc_reminder_emails", { p_limit: rules.cronBatch });
  if (error) throw new Error(`reminder queue not read: ${error.code}`);
  const rows = (data ?? []) as Row[];
  const stopAt = Date.now() + STOP_AFTER_MS;
  if (!emailConfigured()) return { due: rows.length, sent: 0, failed: 0, skipped: "no email key", messages: later, results: await followersTold(), directory: await directoryTold(svc), races: await racesTold() };

  const counts = { due: rows.length, sent: 0, failed: 0, later: 0 };
  for (const r of rows) {
    if (Date.now() > stopAt) { counts.later += 1; continue; }
    const out = await sendNoticeEmail({ to: r.email, title: `Reminder: ${r.title}`, path: "/reminders", asked: r.kind === "care_due" }, reminderKey(r.id, r.due_at));
    if (worthRetrying(out)) { counts.later += 1; continue; }
    counts[out.ok ? "sent" : "failed"] += 1;
    const saved = await svc.rpc("svc_reminder_email_result", { p_id: r.id, p_due_at: r.due_at, p_error: out.ok ? null : WHY_NOT });
    if (saved.error) console.error("reminder email result not saved", saved.error.code);
  }
  const notices = await sendNotices(svc, rules.cronBatch, stopAt);
  return { ...counts, notices, messages: later, results: await followersTold(), directory: await directoryTold(svc), races: await racesTold() };
});
