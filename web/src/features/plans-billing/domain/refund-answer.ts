import { StripeError } from "./stripe-error.ts";

export type StripeRefund = { id: string; status?: string | null };
export type RefundAnswer = { status: "succeeded" | "pending" | "failed" | "canceled"; ref: string | null } | "unknown";
const KNOWN = new Set(["succeeded", "pending", "failed", "canceled"]);
const REFUSED_FROM = 400, REFUSED_TO = 500;
const BUSY = new Set([409, 429]);

/** What Stripe said about a refund. */
export function refundSaid(r: StripeRefund): RefundAnswer {
  const status = KNOWN.has(r.status ?? "") ? (r.status as "succeeded") : "pending";
  return { status, ref: r.id };
}

/** Stripe said no: failed. No answer at all, or "busy": we don't know, so the refund stays open and is asked about again. */
export function refundTrouble(e: unknown): RefundAnswer {
  const refused = e instanceof StripeError && e.status >= REFUSED_FROM && e.status < REFUSED_TO && !BUSY.has(e.status);
  return refused ? { status: "failed", ref: null } : "unknown";
}
