import { sendWith } from "../email/core.ts";
import type { EmailProvider } from "./types.ts";

// Settings live in Vercel: RESEND_API_KEY (secret), EMAIL_FROM, EMAIL_REPLY_TO.
const config = () => ({ apiKey: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM, replyTo: process.env.EMAIL_REPLY_TO });

export const resendEmail: EmailProvider = {
  name: "resend",
  ready: () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
  send: (email, key) => sendWith(fetch, config(), email, key),
  async check() {
    const key = process.env.RESEND_API_KEY;
    if (!key) return { status: 0 };
    const res = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    const said = (await res.json().catch(() => ({}))) as { name?: string };
    return { status: res.status, name: typeof said.name === "string" ? said.name : undefined };
  },
};
