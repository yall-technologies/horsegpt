import "server-only";
import { supabaseService } from "@core/supabase/service";
import { refundSaid, refundTrouble, type RefundAnswer, type StripeRefund } from "../domain/refund-answer";
import { stripe } from "./stripe-request";

export type RefundJob = { refund_id: string; charge: string | null; payment_intent: string | null; amount_cents: number };

/** Sends one refund to Stripe and saves the answer. The refund's own number is the repeat key, so asking twice never pays twice. */
export async function sendRefund(job: RefundJob): Promise<{ answer: RefundAnswer; why?: string }> {
  let answer: RefundAnswer, why: string | undefined;
  try {
    const from = job.payment_intent ? { payment_intent: job.payment_intent } : { charge: job.charge };
    answer = refundSaid(await stripe<StripeRefund>("POST", "/refunds",
      { ...from, amount: job.amount_cents, metadata: { refund_request_id: job.refund_id } }, `hg-refund-${job.refund_id}`));
  } catch (e) {
    why = e instanceof Error ? e.message : "no answer";
    console.error("billing.refund", job.refund_id, why);
    answer = refundTrouble(e);
  }
  if (answer === "unknown") return { answer, why };
  const svc = supabaseService();
  const saved = svc && (await svc.rpc("svc_refund_answer", { p_refund: job.refund_id, p_ref: answer.ref, p_status: answer.status }));
  // Stripe answered but we couldn't write it down: leave it open, so "Check again" picks up the same refund.
  return saved && !saved.error ? { answer, why } : { answer: "unknown", why: "The answer didn't save." };
}
