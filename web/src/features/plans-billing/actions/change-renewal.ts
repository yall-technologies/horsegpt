"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { stripe } from "../services/stripe-request";
import { stripeReady } from "../services/stripe-ready";

export type RenewalResult = { ok: true; renews: boolean } | { ok: false; error: string };
const STILL_PAYING = ["active", "trialing", "past_due"];

/** Stops or restarts a member's own plan at the end of the time they paid for (Stripe TEST MODE). Nothing is refunded or charged here. */
export async function changeRenewal(renew: boolean): Promise<RenewalResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first." };
  if (!stripeReady()) return { ok: false, error: "Billing isn't open yet." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("subscriptions").select("stripe_subscription_id").eq("account_id", me.userId).in("status", STILL_PAYING);
  if (error) return { ok: false, error: "Your plan didn't load. Try again." };
  if (data.length === 0) return { ok: false, error: "You don't pay for a plan right now." };
  try {
    for (const row of data) {
      await stripe("POST", `/subscriptions/${encodeURIComponent(row.stripe_subscription_id as string)}`, { cancel_at_period_end: !renew });
    }
  } catch (e) {
    console.error("billing.renewal", e instanceof Error ? e.message : e);
    return { ok: false, error: "That didn't go through, so nothing changed. Try again in a minute." };
  }
  // Stripe tells the webhook what changed; this only keeps the member's own request on the record.
  await sb.rpc(renew ? "billing_request_resume" : "billing_request_cancel");
  revalidatePath("/plans");
  return { ok: true, renews: renew };
}
