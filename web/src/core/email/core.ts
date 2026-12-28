// Email building and sending through Resend's REST API. No "server-only" here so unit tests can load it;
// lib/email/send.ts is the server-only entry the app uses.
// Brand rule: emails say HorseGPT only. Never a person's private name, the owner company, or another brand.

const BARE_256 = 256;
const SUBJECT_MAX = 200;
// One slow answer must not use up a whole run. The same email is then tried again under the same key.
const SEND_TIMEOUT_MS = 10_000;
export type Email = { to: string; subject: string; html: string; text: string; tag: string };
export type SendResult = { ok: true; id: string } | { ok: false; reason: "not_configured" | "bad_address" | "rejected" | "network"; busy?: true };
export type EmailConfig = { apiKey?: string; from?: string; replyTo?: string };

const ADDRESS = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// Only http(s) links on the site's own origin go into an email button.
export function safeLink(link: string, siteUrl: string): string | null {
  try {
    const u = new URL(link);
    const site = new URL(siteUrl);
    if (!/^https?:$/.test(u.protocol) || u.origin !== site.origin) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function layout(title: string, bodyHtml: string, buttonText: string | null, buttonUrl: string | null, footer: string): string {
  const button = buttonText && buttonUrl
    ? `<p style="margin:24px 0"><a href="${escapeHtml(buttonUrl)}" style="background:#095751;color:#FFFFFF;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;display:inline-block">${escapeHtml(buttonText)}</a></p>
<p style="font-size:13px;color:#45504E">If the button doesn't work, copy this link: <br><span style="word-break:break-all">${escapeHtml(buttonUrl)}</span></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#F8F4EA;font-family:Inter,Arial,sans-serif;color:#14201F">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:18px;font-weight:700;margin:0 0 24px">HorseGPT</p>
<h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(title)}</h1>
${bodyHtml}${button}
<p style="font-size:13px;color:#45504E;margin-top:32px">${escapeHtml(footer)} Questions? Write to support@horsegpt.com.</p>
</div></body></html>`;
}

export function inviteEmail(p: { to: string; link: string; siteUrl: string }): Email | null {
  const link = safeLink(p.link, p.siteUrl);
  if (!link || !ADDRESS.test(p.to)) return null;
  const subject = "You're invited to HorseGPT";
  const text = `You're invited to HorseGPT.\n\nHorseGPT answers horse questions, looks up pedigrees, and keeps your barn organized. Members join by invite.\n\nThis link is just for ${p.to} and works once:\n${link}\n\nIf you weren't expecting this, you can ignore it.\nQuestions? Write to support@horsegpt.com.`;
  const html = layout(
    "You're invited to HorseGPT",
    `<p>HorseGPT answers horse questions, looks up pedigrees, and keeps your barn organized. Members join by invite.</p>
<p>This link is just for <b>${escapeHtml(p.to)}</b> and works once.</p>`,
    "Accept your invite", link, "If you weren't expecting this, you can ignore it.");
  return { to: p.to, subject, html, text, tag: "invite" };
}

export type Receipt = {
  to: string; planName: string; amountCents: number; currency: string; paidAt: Date;
  periodEnd?: Date | null; invoiceUrl?: string | null; testMode: boolean;
};

export function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
}

function day(d: Date): string {
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

export function receiptEmail(r: Receipt): Email | null {
  if (!ADDRESS.test(r.to) || !Number.isInteger(r.amountCents) || r.amountCents < 0) return null;
  const amount = formatMoney(r.amountCents, r.currency);
  const test = r.testMode ? "[TEST] " : "";
  const subject = `${test}Your HorseGPT receipt: ${amount}`;
  let invoice: string | null = null;
  if (r.invoiceUrl) {
    try {
      const u = new URL(r.invoiceUrl);
      if (u.protocol === "https:" && /(^|\.)stripe\.com$/.test(u.hostname)) invoice = u.toString();
    } catch { /* ignore a bad link */ }
  }
  const lines = [
    `Plan: ${r.planName}`,
    `Amount paid: ${amount}`,
    `Paid on: ${day(r.paidAt)}`,
    ...(r.periodEnd ? [`Renews on: ${day(r.periodEnd)}`] : []),
  ];
  const text = `${r.testMode ? "TEST MODE: no real money moved.\n\n" : ""}Thanks for your HorseGPT plan.\n\n${lines.join("\n")}\n${invoice ? `\nFull receipt: ${invoice}\n` : ""}\nYou can change or cancel your plan any time from Account > Plan.\nQuestions? Write to support@horsegpt.com.`;
  const html = layout(
    "Thanks for your HorseGPT plan",
    `${r.testMode ? `<p style="background:#FCF3DA;padding:8px 12px;border-radius:8px"><b>Test mode:</b> no real money moved.</p>` : ""}
<table style="border-collapse:collapse;margin:8px 0">${lines.map((l) => {
      const [k = "", ...v] = l.split(": ");
      return `<tr><td style="padding:4px 16px 4px 0;color:#45504E">${escapeHtml(k)}</td><td style="padding:4px 0;font-weight:600">${escapeHtml(v.join(": "))}</td></tr>`;
    }).join("")}</table>
<p>You can change or cancel your plan any time from Account &gt; Plan.</p>`,
    invoice ? "See full receipt" : null, invoice, "This receipt is for your records.");
  return { to: r.to, subject, html, text, tag: "receipt" };
}

/** A reminder or a notice, with the same words the app shows. The path opens the right screen on the site; anything else is left out. */
export function noticeEmail(p: { to: string; title: string; body?: string | null; path?: string | null; siteUrl: string; asked?: boolean }): Email | null {
  const title = p.title.replace(/\s+/g, " ").trim();
  if (!ADDRESS.test(p.to) || !title) return null;
  const link = p.path && /^\/(?!\/)/.test(p.path) ? safeLink(p.siteUrl + p.path, p.siteUrl) : null;
  // A date's reminder is turned off where the member set it; everything else on the notice settings.
  const settings = `${p.siteUrl}${p.asked ? "/reminders" : "/notifications/settings"}`;
  const why = p.asked ? "You're getting this because you asked for an email about this date." : "You're getting this because email is on for this kind of notice.";
  const text = [title, p.body, link && `Open it: ${link}`, `${why} Change that here: ${settings}`, "Questions? Write to support@horsegpt.com."].filter(Boolean).join("\n\n");
  const body = `${p.body ? `<p>${escapeHtml(p.body)}</p>` : ""}`;
  const change = `<p style="font-size:13px"><a href="${escapeHtml(settings)}" style="color:#095751">${p.asked ? "Stop or change this reminder" : "Choose what gets emailed"}</a></p>`;
  const html = layout(title, body, link ? "Open in HorseGPT" : null, link, why).replace("</div></body>", `${change}\n</div></body>`);
  return { to: p.to, subject: title.slice(0, SUBJECT_MAX), html, text, tag: "notice" };
}

const BAD_REQUEST = 400;
const BAD_CONTENT = 422;
/** True when trying this same email again could work: the service was busy, down, or not set up yet. */
export function worthRetrying(r: SendResult): boolean {
  return !r.ok && (r.reason === "network" || r.reason === "not_configured" || r.busy === true);
}

// Sends one email. Never throws; never logs the key or the email body.
export async function sendWith(fetchImpl: typeof fetch, cfg: EmailConfig, e: Email, idempotencyKey?: string): Promise<SendResult> {
  if (!cfg.apiKey || !cfg.from) return { ok: false, reason: "not_configured" };
  if (!ADDRESS.test(e.to)) return { ok: false, reason: "bad_address" };
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey.slice(0, BARE_256) } : {}),
      },
      body: JSON.stringify({
        from: cfg.from, to: [e.to], subject: e.subject, html: e.html, text: e.text,
        ...(cfg.replyTo ? { reply_to: cfg.replyTo } : {}),
        tags: [{ name: "kind", value: e.tag }],
      }),
    });
    if (!res.ok) return { ok: false, reason: "rejected", ...(res.status === BAD_REQUEST || res.status === BAD_CONTENT ? {} : { busy: true as const }) };
    const body = (await res.json().catch(() => ({}))) as { id?: string };
    return body.id ? { ok: true, id: body.id } : { ok: false, reason: "rejected" };
  } catch {
    return { ok: false, reason: "network" };
  }
}
