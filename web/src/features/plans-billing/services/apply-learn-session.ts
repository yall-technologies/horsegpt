import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { sellerChargePaid } from "./seller-charge-paid";
import { stripe } from "./stripe-request";
import {
  judgeLearnSession, periodEndIso, sessionInvoiceId, sessionPaymentIntent, sessionSubscriptionId, type LearnSession, type SessionVerdict,
} from "../domain/learn-pay";

// Records a finished Learn Checkout (TEST MODE). Used by the return page /learn/paid (so a preview build works on its own) and by
// app/api/stripe/webhook (the backup). The database calls are idempotent, so running both is safe. A refusal is an answer, not a throw;
// a database or Stripe failure throws, so the webhook answers 500 and Stripe retries.
type Svc = NonNullable<ReturnType<typeof supabaseService>>;
export type LearnApplied = { verdict: SessionVerdict; result: string };

export async function applyLearnSession(svc: Svc, session: LearnSession, signedInUser: string | null): Promise<LearnApplied> {
  const verdict = judgeLearnSession(session, signedInUser);
  if (!verdict.ok) return { verdict, result: `refused_${verdict.reason}` };
  const session_id = session.id ?? "";
  if (verdict.kind === "purchase") {
    const { data, error } = await svc.rpc("svc_learn_purchase_paid", {
      p_purchase: verdict.purchaseId, p_session: session_id, p_amount: session.amount_total ?? 0, p_currency: session.currency ?? "",
      p_payment_intent: sessionPaymentIntent(session), p_livemode: Boolean(session.livemode),
    });
    if (error) throw new Error(`purchase paid: ${error.message}`);
    await sellerChargePaid(svc, session);
    return { verdict, result: String(data) };
  }
  let sub = session.subscription;
  const subId = sessionSubscriptionId(session);
  if (subId && typeof sub !== "object") sub = await stripe<NonNullable<Exclude<LearnSession["subscription"], string>>>("GET", `/subscriptions/${subId}`);
  const invoice = sessionInvoiceId(session) ?? (typeof sub === "object" && sub && typeof sub.latest_invoice === "string" ? sub.latest_invoice : null);
  if (!invoice || !subId) return { verdict, result: "refused_no_invoice" };
  const { data, error } = await svc.rpc("svc_learn_membership_paid", {
    p_membership: verdict.membershipId, p_invoice: invoice, p_amount: session.amount_total ?? 0, p_currency: session.currency ?? "",
    p_subscription: subId, p_period_end: periodEndIso(typeof sub === "object" ? sub : null), p_session: session_id, p_livemode: Boolean(session.livemode),
  });
  if (error) throw new Error(`membership paid: ${error.message}`);
  await sellerChargePaid(svc, session);
  return { verdict, result: String(data) };
}
