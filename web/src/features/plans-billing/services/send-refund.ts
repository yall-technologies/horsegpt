import "server-only";
import { supabaseService } from "@core/supabase/service";
import { refundSaid, refundTrouble, type RefundAnswer } from "../domain/refund-answer";
import { refundOnce, type RefundJob } from "../domain/refund-once";
import { stripe } from "./stripe-request";

export type { RefundJob };

/** Sends one refund to Stripe, or finds the one already made, and saves the answer. */
export async function sendRefund(job: RefundJob): Promise<{ answer: RefundAnswer; why?: string }> {
  let answer: RefundAnswer, why: string | undefined;
  try {
    answer = refundSaid(await refundOnce(stripe, job));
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
