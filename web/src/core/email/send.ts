import "server-only";
import { headers } from "next/headers";
import { MEMBER_HOSTS } from "@core/hosts";
import { inviteEmail, noticeEmail, receiptEmail, sendWith, type Receipt, type SendResult } from "@core/email/core";

// Settings live in Vercel: RESEND_API_KEY (secret), EMAIL_FROM, EMAIL_REPLY_TO.
function config() {
  return { apiKey: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM, replyTo: process.env.EMAIL_REPLY_TO };
}

// The address people should open: NEXT_PUBLIC_SITE_URL if set, else the host this request came in on.
export async function siteUrl(): Promise<string> {
  const set = process.env.NEXT_PUBLIC_SITE_URL;
  if (set) return set.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  // On live, a link always opens the members' site, whatever address the scheduler or an admin came in on.
  if (process.env.VERCEL_ENV === "production" && !MEMBER_HOSTS.has(host)) return "https://horsegpt.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export function emailConfigured(): boolean {
  const c = config();
  return Boolean(c.apiKey && c.from);
}

export async function sendInviteEmail(to: string, link: string, inviteId: string): Promise<SendResult> {
  const e = inviteEmail({ to, link, siteUrl: await siteUrl() });
  if (!e) return { ok: false, reason: "bad_address" };
  return sendWith(fetch, config(), e, `invite-${inviteId}`);
}

// For the Stripe webhook (invoice.paid): one receipt per invoice id, safe to call twice.
export async function sendReceiptEmail(r: Receipt, invoiceId: string): Promise<SendResult> {
  const e = receiptEmail(r);
  if (!e) return { ok: false, reason: "bad_address" };
  return sendWith(fetch, config(), e, `receipt-${invoiceId}`);
}

// Reminders and notices. The key makes a second try of the same one safe.
export async function sendNoticeEmail(p: { to: string; title: string; body?: string | null; path?: string | null; asked?: boolean }, key: string): Promise<SendResult> {
  const e = noticeEmail({ ...p, siteUrl: await siteUrl() });
  if (!e) return { ok: false, reason: "bad_address" };
  return sendWith(fetch, config(), e, key);
}
