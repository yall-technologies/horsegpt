import "server-only";
import { signForTest } from "../domain/billing-rules";
import { noticeFailed } from "../domain/notice-result";
import { stripeConnectWebhookRoute } from "./stripe-connect-webhook-route";
import { stripeWebhookRoute } from "./stripe-webhook-route";

const MS = 1000;
const DOORS = { plans: stripeWebhookRoute, connect: stripeConnectWebhookRoute } as const;

/** Runs a failed payment notice through its own door again. The door asks Stripe for the real notice, as it always does. */
export async function resendNotice(door: keyof typeof DOORS, id: string, type?: string): Promise<{ ok: boolean; said: string }> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return { ok: false, said: "Payments aren't set up here." };
  const body = JSON.stringify({ id, type, livemode: false });
  const headers = { "stripe-signature": signForTest(body, secret, Math.floor(Date.now() / MS)) };
  const res = await DOORS[door](new Request("https://horsegpt.com/resend", { method: "POST", body, headers }));
  const said = (await res.json().catch(() => ({}))) as { result?: string; error?: string };
  const word = said.result ?? said.error ?? "no answer";
  return { ok: res.ok && !noticeFailed(word), said: word };
}
