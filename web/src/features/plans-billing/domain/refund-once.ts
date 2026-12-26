import type { StripeRefund } from "./refund-answer.ts";

type Listed = StripeRefund & { metadata?: Record<string, string> | null };
type Page = { data: Listed[]; has_more?: boolean };
type Ask = <T>(method: "GET" | "POST", path: string, params: Record<string, unknown>, repeatKey?: string) => Promise<T>;
export type RefundJob = { refund_id: string; charge: string | null; payment_intent: string | null; amount_cents: number };

const PAGE = 100; // the most Stripe lists at once

/** The refund Stripe already made for this job, or null. Every page is read, so "null" means it really isn't there. */
async function alreadyMade(ask: Ask, from: Record<string, unknown>, id: string): Promise<Listed | null> {
  let after: string | undefined;
  for (;;) {
    const page = await ask<Page>("GET", "/refunds", { ...from, limit: PAGE, starting_after: after });
    const made = page.data.find((r) => r.metadata?.refund_request_id === id);
    if (made) return made;
    const last = page.data.at(-1);
    if (!page.has_more || !last) return null;
    after = last.id;
  }
}

/**
 * One refund, never twice. Stripe forgets a repeat key after about a day, so the key alone is not enough: first look for
 * this refund's own number on the payment, and send only when it isn't there. When the look itself fails, nothing is sent
 * and nobody may call the refund failed, because an earlier try may have paid.
 */
export async function refundOnce(ask: Ask, job: RefundJob): Promise<StripeRefund> {
  const from = job.payment_intent ? { payment_intent: job.payment_intent } : { charge: job.charge };
  const made = await alreadyMade(ask, from, job.refund_id).catch((e: unknown) => {
    throw new Error(`could not look for an earlier refund: ${e instanceof Error ? e.message : "no answer"}`);
  });
  return made ?? ask<StripeRefund>("POST", "/refunds",
    { ...from, amount: job.amount_cents, metadata: { refund_request_id: job.refund_id } }, `hg-refund-${job.refund_id}`);
}
