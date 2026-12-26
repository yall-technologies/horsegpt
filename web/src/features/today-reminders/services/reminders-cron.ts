import "server-only";
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";
import { remindDirectory } from "@features/directory-services/server";
import { tellFollowers } from "@features/results-standings/server";
import { loadDaysheetRules } from "../data/load-daysheet-rules";

type Row = { id: string; email: string; kind: string; title: string; occurs_at: string | null };
const TITLE_MAX = 200;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function remindersCronGet(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });

  const directory = await remindDirectory(svc);
  const results = await tellFollowers();
  const rules = await loadDaysheetRules();
  const { data, error } = await svc.rpc("reminders_email_batch", { p_limit: rules.cronBatch });
  if (error) return NextResponse.json({ error: "Could not read the reminder queue" }, { status: 502 });
  const rows = (data ?? []) as Row[];

  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return NextResponse.json({ due: rows.length, sent: 0, failed: 0, skipped: "no email key", results, directory });

  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  const sent: string[] = [];
  const failed: { id: string; why: string }[] = [];
  for (const r of rows) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `reminder-${r.id}` },
        body: JSON.stringify({
          from, to: [r.email], reply_to: process.env.EMAIL_REPLY_TO || undefined,
          subject: `Reminder: ${r.title}`.slice(0, TITLE_MAX),
          text: `${r.title}\n\n${site ? `Mark it done or snooze it: ${site}/reminders\n` : ""}You are getting this because you set an email reminder in HorseGPT.`,
          html: `<p><strong>${esc(r.title)}</strong></p>${site ? `<p><a href="${esc(site)}/reminders">Mark it done or snooze it in HorseGPT</a></p>` : ""}<p style="color:#666">You are getting this because you set an email reminder in HorseGPT.</p>`,
        }),
      });
      if (res.ok) sent.push(r.id); else failed.push({ id: r.id, why: `Email service answered ${res.status}` });
    } catch { failed.push({ id: r.id, why: "Email service did not answer" }); }
  }
  if (sent.length) await svc.rpc("reminders_mark_sent", { p_ids: sent, p_error: null });
  for (const f of failed) await svc.rpc("reminders_mark_sent", { p_ids: [f.id], p_error: f.why });
  return NextResponse.json({ due: rows.length, sent: sent.length, failed: failed.length, results, directory });
}
