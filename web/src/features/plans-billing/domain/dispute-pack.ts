export type DisputeRow = {
  id: string; stripe_ref: string; amount_cents: number; currency: string; status: string; reason: string | null;
  respond_by: string | null; opened_at: string; purchase_kind: string | null; buyer_name: string | null;
};

type Span = { covers_from?: string | null; covers_to?: string | null };
export type DisputePack = {
  dispute: { reference: string; charge: string | null; payment_intent: string | null; amount_cents: number; currency: string; status: string; reason: string | null; opened_at: string; respond_by: string | null };
  buyer: { name: string; email: string | null; member_no: number; joined_at: string; last_sign_in_at: string | null } | null;
  sale: ({ what: string; amount_cents: number; paid_at: string | null; reference: string | null; receipt_url: string | null } & Span) | null;
  consent: { agreed_at: string; version: string | null; text_hash: string | null; interval: "month" | "year"; text?: string | null } | null;
  use: { what: string; count: number; first_at: string | null; last_at: string | null } | null;
  cancel: { asked_at: string | null; ended_at: string | null } | null;
  refunds: { reference: string | null; amount_cents: number; status: string; at: string }[];
  support: { ticket_no: number | string; topic: string; opened_at: string; first_reply_at: string | null; status: string }[];
  made_at: string;
};

const STATUS: Record<string, string> = { needs_response: "Needs an answer", under_review: "Stripe is deciding", won: "Won", lost: "Lost" };
const REASON: Record<string, string> = {
  fraudulent: "They say they didn't make this payment", subscription_canceled: "They say they had cancelled", duplicate: "They say they were charged twice",
  product_not_received: "They say they never got it", product_unacceptable: "They say it wasn't as described", credit_not_processed: "They say a refund is owed",
  unrecognized: "They don't recognize the charge", general: "No reason given",
};
export const disputeStatus = (s: string) => STATUS[s] ?? s;
export const disputeReason = (r: string | null) => (r ? REASON[r] ?? r.replaceAll("_", " ") : "No reason given");

/** What our records don't show, so nobody sends a pack thinking it is complete. */
export function missingEvidence(p: DisputePack): string[] {
  if (!p.sale) return ["This charge doesn't match any sale in HorseGPT. Look it up in Stripe before answering."];
  const plan = p.sale.reference?.startsWith("in_") ?? false;
  return [
    !p.buyer && "The buyer's account is not on file.",
    plan && !p.consent && "No record that the buyer ticked the renewal box.",
    p.consent && !p.consent.text && "The renewal wording has changed since they agreed, so only its fingerprint is shown.",
    p.use ? p.use.count === 0 && "No use was recorded between the payment and the dispute." : "Nothing records whether this was used, such as a scan at the gate.",
    p.refunds.length > 0 && "A refund was already given on this sale. Check it before answering.",
  ].filter((x): x is string => Boolean(x));
}

/** The facts under Stripe's own evidence field names, ready to copy into its dispute form. Empty fields are left out. */
export function stripeEvidence(p: DisputePack): Record<string, string> {
  const use = p.use?.count ? `${p.use.what}: ${p.use.count}, first ${p.use.first_at}, last ${p.use.last_at}` : null;
  const fields: Record<string, string | null | undefined> = {
    customer_name: p.buyer?.name,
    customer_email_address: p.buyer?.email,
    product_description: p.sale?.what,
    service_date: p.sale?.covers_from ?? p.sale?.paid_at,
    access_activity_log: use,
    cancellation_policy_disclosure: p.consent && `Agreed ${p.consent.agreed_at}, wording ${p.consent.version ?? "not named"}${p.consent.text ? `: "${p.consent.text}"` : ""}`,
    cancellation_rebuttal: p.cancel && (p.cancel.asked_at || p.cancel.ended_at ? `Cancel asked ${p.cancel.asked_at ?? "not recorded"}, ended ${p.cancel.ended_at ?? "not yet"}` : "No cancel request was recorded before this dispute."),
  };
  return Object.fromEntries(Object.entries(fields).filter((e): e is [string, string] => Boolean(e[1])));
}

/** The whole pack as one file: Stripe's fields first, then every record behind them, then what is missing. */
export const packJson = (p: DisputePack) => JSON.stringify({ stripe_evidence: stripeEvidence(p), missing: missingEvidence(p), records: p }, null, 2);
