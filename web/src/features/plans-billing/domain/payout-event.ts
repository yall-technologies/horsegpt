// Reads a Stripe payout notice. Anything that isn't about a payout gives null.
export type PayoutReport = { ref: string; outcome: "sent" | "paid" | "failed"; reason: string | null; payoutId: string | null };

const OUTCOMES: Readonly<Record<string, PayoutReport["outcome"]>> = { "payout.created": "sent", "payout.paid": "paid", "payout.failed": "failed" };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const CODE = /^[A-Za-z0-9_]{2,60}$/;

const matching = (value: unknown, shape: RegExp) => (typeof value === "string" && shape.test(value) ? value : null);

export function payoutReport(type: string, object: Record<string, unknown>): PayoutReport | null {
  const outcome = OUTCOMES[type];
  const ref = matching(object.id, /^po_[A-Za-z0-9_]{3,100}$/);
  if (!outcome || !ref) return null;
  const meta = (object.metadata ?? {}) as Record<string, unknown>;
  return { ref, outcome, reason: matching(object.failure_code, CODE), payoutId: matching(meta.payout_id, UUID) };
}
