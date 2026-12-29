import "server-only";
import { resendEmail } from "./resend-email";
import { supabaseText } from "./supabase-text";
import type { Notifier } from "./types";
import { webPushAlert } from "./web-push-alert";

// To add a service: write its provider in this folder and name it here. The setting picks one by name; empty means the first.
const EMAIL = [resendEmail];
const TEXT = [supabaseText];
const ALERT = [webPushAlert];

function pick<P extends { name: string }>(list: P[], setting: string): P {
  const name = process.env[setting] || list[0]?.name;
  const found = list.find((p) => p.name === name);
  if (!found) throw new Error(`${setting} names a service this app doesn't have: ${name}`);
  return found;
}

/** The one way the app sends anything: `notifier().email`, `.text` or `.alert`. */
export const notifier = (): Notifier => ({
  email: pick(EMAIL, "EMAIL_PROVIDER"), text: pick(TEXT, "TEXT_PROVIDER"), alert: pick(ALERT, "ALERT_PROVIDER"),
});
