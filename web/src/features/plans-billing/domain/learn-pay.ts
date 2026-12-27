// Paid Learn content: the Stripe Checkout requests (TEST MODE), the checks before a payment is recorded, which webhook events
// belong to Learn, and the plain words for refusals. Pure functions with no server-only imports, so the unit tests can run them.
// Backend: migration 20261217110000_horsegpt_learn_paid.sql. Learn payments must never reach stripe_apply_event (it changes the AI plan).
import { money } from "../../../../lib/invoices.ts";

const BARE_120 = 120;
const BARE_1000 = 1000;
export { money };

export type LearnKind = "course" | "video";
export type LearnAccess = "free" | "paid" | "members";
export type LearnMetaKind = "learn_purchase" | "learn_membership";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

// ---------------------------------------------------------------- Checkout requests

export type PurchaseFacts = { purchaseId: string; buyerId: string; title: string; creatorName: string; amountCents: number };
export type MembershipFacts = { membershipId: string; memberId: string; creatorId: string; creatorName: string; monthlyCents: number };

/** Where Stripe sends the buyer afterwards. The braces stay literal: Stripe fills in the session id. */
export function learnUrls(origin: string, back: string) {
  const path = safeLearnPath(back);
  return {
    success: `${origin}/learn/paid?session_id={CHECKOUT_SESSION_ID}&back=${encodeURIComponent(path)}`,
    cancel: `${origin}${path}`,
  };
}

/** Only addresses inside Learn: starts with /learn, no "//" or backslash. */
export function safeLearnPath(v: unknown, fallback = "/learn"): string {
  const s = String(v ?? "");
  return /^\/learn(\/|\?|$)/.test(s) && !s.startsWith("//") && !s.includes("\\") && !/[\r\n]/.test(s) ? s : fallback;
}

/** Adds ?key=value (or &key=value) to a path, replacing the same key. */
export function withParam(path: string, key: string, value: string): string {
  const [base, query = ""] = path.split("?", 2);
  const params = new URLSearchParams(query);
  params.set(key, value);
  return `${base}?${params.toString()}`;
}

export function purchaseCheckoutParams(p: PurchaseFacts, urls: { success: string; cancel: string }): Record<string, unknown> {
  const meta = { kind: "learn_purchase", purchase_id: p.purchaseId, buyer_id: p.buyerId };
  return {
    mode: "payment",
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: p.amountCents, product_data: { name: p.title.slice(0, BARE_120) } } }],
    client_reference_id: p.purchaseId,
    metadata: meta,
    payment_intent_data: { metadata: meta, description: `${p.title} by ${p.creatorName}`.slice(0, 200) },
    success_url: urls.success,
    cancel_url: urls.cancel,
  };
}

export function membershipCheckoutParams(m: MembershipFacts, urls: { success: string; cancel: string }): Record<string, unknown> {
  const meta = { kind: "learn_membership", membership_id: m.membershipId, member_id: m.memberId, creator_id: m.creatorId };
  return {
    mode: "subscription",
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "usd", unit_amount: m.monthlyCents, recurring: { interval: "month" },
        product_data: { name: `${m.creatorName}'s membership`.slice(0, BARE_120) },
      },
    }],
    client_reference_id: m.membershipId,
    metadata: meta,
    subscription_data: { metadata: meta, description: `Membership: ${m.creatorName}`.slice(0, 200) },
    success_url: urls.success,
    cancel_url: urls.cancel,
  };
}

// ---------------------------------------------------------------- what is a Learn payment

type Meta = Record<string, string> | null | undefined;

/** "purchase" or "membership" when the metadata says this is Learn money; null for everything else. */
export function learnKind(meta: Meta): "purchase" | "membership" | null {
  if (meta?.kind === "learn_purchase" && isId(meta.purchase_id)) return "purchase";
  if (meta?.kind === "learn_membership" && isId(meta.membership_id)) return "membership";
  return null;
}
export const isLearnSession = (s: { metadata?: Meta } | null | undefined) => learnKind(s?.metadata) !== null;

/** The subscription metadata Stripe puts on an invoice (newer API: parent.subscription_details; older: subscription_details). */
export function invoiceSubscriptionMeta(inv: Record<string, unknown> | null | undefined): Meta {
  const parent = inv?.parent as { subscription_details?: { metadata?: Meta } } | null | undefined;
  const old = inv?.subscription_details as { metadata?: Meta } | null | undefined;
  return parent?.subscription_details?.metadata ?? old?.metadata ?? null;
}

/** The subscription id an invoice belongs to (either API shape), or null. */
export function invoiceSubscriptionId(inv: Record<string, unknown> | null | undefined): string | null {
  const parent = inv?.parent as { subscription_details?: { subscription?: string } } | null | undefined;
  const direct = inv?.subscription;
  const id = parent?.subscription_details?.subscription ?? (typeof direct === "string" ? direct : (direct as { id?: string } | null)?.id);
  return typeof id === "string" && id ? id : null;
}

export type LearnRoute = "session" | "invoice" | "subscription" | "charge" | "dispute" | null;

/**
 * Which Learn handler an event might belong to. null = not Learn's (goes on to stripe_apply_event).
 * "invoice" and "charge" and "dispute" still need a look (the invoice's subscription, the payment's metadata); the handler
 * answers "not Learn" for those and the event carries on. A session or subscription that carries Learn metadata is Learn's for sure.
 */
export function learnRoute(type: string, obj: Record<string, unknown>): LearnRoute {
  const meta = obj.metadata as Meta;
  if (type === "checkout.session.completed") return isLearnSession({ metadata: meta }) ? "session" : null;
  if (type.startsWith("customer.subscription.")) return meta?.kind === "learn_membership" ? "subscription" : null;
  if (type.startsWith("invoice.")) return "invoice";
  if (type === "charge.refunded" || type === "refund.created" || type === "refund.updated" || type === "charge.refund.updated") return "charge";
  if (type.startsWith("charge.dispute.")) return "dispute";
  return null;
}

// ---------------------------------------------------------------- the check before a payment is recorded

export type LearnSession = {
  id?: string; mode?: string; status?: string | null; payment_status?: string; amount_total?: number | null; currency?: string | null;
  livemode?: boolean; metadata?: Meta; payment_intent?: string | { id?: string } | null; invoice?: string | { id?: string } | null;
  subscription?: string | {
    id?: string; status?: string; metadata?: Meta; current_period_end?: number | null;
    items?: { data?: { current_period_end?: number | null }[] };
    latest_invoice?: string | { id?: string } | null;
  } | null;
};

export type SessionVerdict =
  | { ok: true; kind: "purchase"; purchaseId: string; buyerId: string }
  | { ok: true; kind: "membership"; membershipId: string; memberId: string; creatorId: string }
  | { ok: false; reason: "not_learn" | "live_mode" | "not_yours" | "not_paid" };

/**
 * Decide whether a finished Checkout may be recorded. Test mode only, paid, complete, and (when we know who is asking: the
 * return page) made by the signed-in member. The webhook passes no user: Stripe's own copy of the session is the proof.
 */
export function judgeLearnSession(s: LearnSession, signedInUser: string | null): SessionVerdict {
  const kind = learnKind(s.metadata);
  if (!kind) return { ok: false, reason: "not_learn" };
  if (s.livemode) return { ok: false, reason: "live_mode" };
  const meta = s.metadata ?? {};
  const who = kind === "purchase" ? meta.buyer_id : meta.member_id;
  const saleId = kind === "purchase" ? meta.purchase_id : meta.membership_id;
  if (!who || !saleId) return { ok: false, reason: "not_learn" };
  if (signedInUser && who !== signedInUser) return { ok: false, reason: "not_yours" };
  if (s.payment_status !== "paid" || (s.status && s.status !== "complete")) return { ok: false, reason: "not_paid" };
  if (kind === "purchase") return { ok: true, kind, purchaseId: saleId, buyerId: who };
  return { ok: true, kind, membershipId: saleId, memberId: who, creatorId: meta.creator_id ?? "" };
}

const idOf = (v: string | { id?: string } | null | undefined): string | null => (typeof v === "string" ? v : v?.id ?? null) || null;
export const sessionPaymentIntent = (s: LearnSession) => idOf(s.payment_intent);
export const sessionInvoiceId = (s: LearnSession) => idOf(s.invoice) ?? (typeof s.subscription === "object" && s.subscription ? idOf(s.subscription.latest_invoice) : null);
export const sessionSubscriptionId = (s: LearnSession) => idOf(s.subscription as string | { id?: string } | null);

/** The end of the paid period as an ISO time (Stripe sends unix seconds on the subscription, or on its first item). null if unknown. */
export function periodEndIso(sub: { current_period_end?: number | null; items?: { data?: { current_period_end?: number | null }[] } } | string | null | undefined): string | null {
  if (!sub || typeof sub === "string") return null;
  const t = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  return typeof t === "number" && Number.isFinite(t) && t > 0 ? new Date(t * BARE_1000).toISOString() : null;
}

/** What a database answer means to the buyer. */
export type PaidOutcome = { done: boolean; text: string };
export function outcomeWords(result: string): PaidOutcome {
  if (result === "paid" || result === "duplicate") return { done: true, text: "You're in." };
  if (result === "refused_already_owned" || result === "refused_already_member") return { done: true, text: "You already had this, so you were not charged for it twice. If you see a second charge, ask for a refund." };
  if (result === "refused_live") return { done: false, text: "Payments are in test mode only right now, so this one was not counted." };
  if (result === "refused_amount") return { done: false, text: "The price changed while you were paying, so this was not counted. Nothing is lost: ask for a refund or try again." };
  if (result === "refused_canceled") return { done: false, text: "This membership was canceled before the payment arrived." };
  return { done: false, text: "We could not match this payment to your account. If you were charged, ask for a refund." };
}

// ---------------------------------------------------------------- refunds

/** The refund rows to record: one per Stripe refund (the id keeps a repeated event from counting twice). */
export function refundRows(refunds: { id?: string; amount?: number; status?: string }[] | null | undefined): { id: string; amount: number }[] {
  return (refunds ?? [])
    .filter((r) => typeof r.id === "string" && Number.isInteger(r.amount) && (r.amount as number) > 0 && r.status !== "failed" && r.status !== "canceled")
    .map((r) => ({ id: r.id as string, amount: r.amount as number }));
}

// ---------------------------------------------------------------- words

const PROBLEMS: Record<string, string> = {
  off: "Paying isn't switched on yet. Try again later.",
  failed: "The payment page didn't open. Try again in a minute.",
  gone: "That isn't available any more.",
  notforsale: "This isn't for sale.",
  have: "You already have this.",
  own: "This is yours already.",
  rate: "Too many tries. Wait an hour and try again.",
  noplan: "This creator isn't taking members right now.",
  nocards: "This creator can't take cards right now, so this can't be bought yet.",
  nomember: "We couldn't find a membership to cancel.",
};
export const learnProblemText = (code: string | undefined) => (code ? PROBLEMS[code] ?? "That didn't work." : null);

/** Database refusal -> short code for ?problem= . */
export function problemCode(message: string | undefined): string {
  const m = message ?? "";
  if (/HG_NOT_FOR_SALE/.test(m)) return "notforsale";
  if (/HG_HAVE_IT/.test(m)) return "have";
  if (/HG_OWN/.test(m)) return "own";
  if (/HG_RATE_LIMIT/.test(m)) return "rate";
  if (/HG_NO_PLAN/.test(m)) return "noplan";
  if (/HG_NOT_FOUND|row-level security|permission denied/i.test(m)) return "gone";
  return "failed";
}

/** Plain words for the creator's price form. */
export function priceProblemText(message: string | undefined): string {
  const m = message ?? "";
  if (/HG_PRICE/.test(m)) return "Pick a price from $1 to $1,000 (a membership from $1 to $500 a month).";
  if (/HG_NO_PLAN/.test(m)) return "Set your monthly membership price first (on your earnings page), then you can make this members only.";
  if (/HG_NOT_YOURS/.test(m)) return "Only the person who made this can set its price.";
  return "The price didn't save. Check your signal and try again.";
}

export const priceChip = (access: string | undefined, cents: number | null | undefined): string | null =>
  access === "paid" && typeof cents === "number" ? money(cents).replace(/\.00$/, "") : access === "members" ? "Members only" : null;

export const monthlyWords = (cents: number) => `${money(cents).replace(/\.00$/, "")}/month`;
