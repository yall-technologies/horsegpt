// Pure billing helpers (no network, no secrets): Stripe form encoding, webhook signature check,
// checkout-session parameters, and which webhook events need extra facts fetched. Unit-tested in
// tests/unit/billing.test.mjs. Stripe is TEST MODE only until Kinnon says yes to live.
import { createHmac, timingSafeEqual } from "node:crypto";

const BARE_60 = 60;
const BARE_1000 = 1000;
export type Interval = "month" | "year";
export const PLAN_SLUGS = ["starter", "plus", "pro", "max", "business"] as const;
export type PaidPlan = (typeof PLAN_SLUGS)[number];

// Stripe's API takes form-encoded bodies with bracket keys: a[b][0][c]=d.
export function formEncode(obj: Record<string, unknown>, prefix = ""): string {
  const parts: string[] = [];
  const add = (key: string, v: unknown) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) {
      v.forEach((item, i) => add(`${key}[${i}]`, item));
    } else if (typeof v === "object") {
      for (const [k, inner] of Object.entries(v as Record<string, unknown>)) add(`${key}[${k}]`, inner);
    } else {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
    }
  };
  for (const [k, v] of Object.entries(obj)) add(prefix ? `${prefix}[${k}]` : k, v);
  return parts.join("&");
}

export type SigCheck = { ok: true; timestamp: number } | { ok: false; reason: string };

// Checks the Stripe-Signature header ("t=...,v1=...") against the raw body, as Stripe documents:
// HMAC-SHA256 of "<t>.<body>" with the endpoint's signing secret; reject if older than tolerance.
export function verifyStripeSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowSeconds = Math.floor(Date.now() / BARE_1000),
  toleranceSeconds = 300,
): SigCheck {
  if (!header) return { ok: false, reason: "missing signature" };
  if (!secret) return { ok: false, reason: "missing secret" };
  let t = NaN;
  const sigs: string[] = [];
  for (const piece of header.split(",")) {
    const [k, v] = piece.split("=", 2).map((s) => s?.trim());
    if (k === "t") t = Number(v);
    else if (k === "v1" && v) sigs.push(v);
  }
  if (!Number.isFinite(t)) return { ok: false, reason: "bad timestamp" };
  if (sigs.length === 0) return { ok: false, reason: "no v1 signature" };
  if (Math.abs(nowSeconds - t) > toleranceSeconds) return { ok: false, reason: "too old" };
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${rawBody}`, "utf8").digest("hex"), "utf8");
  for (const s of sigs) {
    const got = Buffer.from(s, "utf8");
    if (got.length === expected.length && timingSafeEqual(got, expected)) return { ok: true, timestamp: t };
  }
  return { ok: false, reason: "signature mismatch" };
}

// For tests and local tools: builds a valid header for a body.
export function signForTest(rawBody: string, secret: string, t: number): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${rawBody}`, "utf8").digest("hex")}`;
}

// The settings the database returns for one checkout (horsegpt.svc_checkout_context).
export type CheckoutContext = {
  intent_id: string;
  account_id: string;
  email: string;
  plan_slug: string;
  plan_name: string;
  billing_interval: Interval;
  stripe_price_id: string | null;
  seats: number;
  trial_days: number;
  stripe_customer_id: string | null;
  allow_promo_codes: boolean;
};

// Stripe Checkout Session parameters for a subscription. Business uses quantity = seats and lets the
// buyer change the seat count on the Stripe page; other plans are 1 seat.
export function checkoutSessionParams(ctx: CheckoutContext, customerId: string, origin: string) {
  if (!ctx.stripe_price_id) throw new Error("HG_PLAN_NOT_READY: this plan's price is not set yet");
  const isTeam = ctx.plan_slug === "business";
  const seats = isTeam ? Math.min(Math.max(ctx.seats || 1, 1), 500) : 1;
  const sub: Record<string, unknown> = {
    metadata: { intent_id: ctx.intent_id, plan_slug: ctx.plan_slug, account_id: ctx.account_id, app: "horsegpt" },
  };
  if (ctx.trial_days > 0) {
    sub.trial_period_days = ctx.trial_days;
    sub.trial_settings = { end_behavior: { missing_payment_method: "cancel" } };
  }
  return {
    mode: "subscription",
    customer: customerId,
    client_reference_id: ctx.intent_id,
    line_items: [
      {
        price: ctx.stripe_price_id,
        quantity: seats,
        ...(isTeam ? { adjustable_quantity: { enabled: true, minimum: 1, maximum: 500 } } : {}),
      },
    ],
    subscription_data: sub,
    allow_promotion_codes: ctx.allow_promo_codes ? true : undefined,
    payment_method_collection: "always",
    customer_update: { address: "auto", name: "auto" },
    billing_address_collection: "auto",
    metadata: { intent_id: ctx.intent_id, plan_slug: ctx.plan_slug, app: "horsegpt" },
    success_url: `${origin}/plans?checkout=done&session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/plans?checkout=cancelled`,
  };
}

// The site's own address for return links. Only https origins we serve, or localhost in development.
export function safeOrigin(requestUrl: string, configured?: string): string {
  const c = configured?.replace(/\/$/, "");
  if (c && /^https:\/\/[a-z0-9.-]+$/i.test(c)) return c;
  const u = new URL(requestUrl);
  if (u.protocol === "https:" || u.hostname === "localhost" || u.hostname === "127.0.0.1") return u.origin;
  throw new Error("Unsafe return address");
}

// Events the endpoint is subscribed to (Stripe test endpoint we_1Un7Ut2MeX640A0insGKd5J4).
export const HANDLED_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.trial_will_end",
  "invoice.paid",
  "invoice.payment_succeeded",
  "invoice.payment_failed",
  "charge.refunded",
  "refund.created",
  "refund.updated",
  "charge.refund.updated",
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
]);

export function isInvoiceEvent(type: string) {
  return type === "invoice.paid" || type === "invoice.payment_failed" || type === "invoice.payment_succeeded";
}

// Live-mode keys are refused while STRIPE_MODE is "test" (and STRIPE_MODE must be set to "test" for now).
export function keyAllowed(key: string | undefined, mode: string | undefined): boolean {
  if (!key) return false;
  if (mode !== "test") return false;
  return key.startsWith("sk_test_") || key.startsWith("rk_test_");
}

// The checkout request a member sends. The consent text hash is SHA-256 hex of the renewal wording shown.
export function parseCheckoutBody(body: unknown):
  | { ok: true; plan: PaidPlan; interval: Interval; seats: number; consent: true; termsVersion: string; consentHash: string }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Pick a plan first." };
  const b = body as Record<string, unknown>;
  const plan = String(b.plan ?? "");
  if (!(PLAN_SLUGS as readonly string[]).includes(plan)) return { ok: false, error: "That plan is not for sale." };
  const interval = b.interval === "year" ? "year" : b.interval === "month" ? "month" : null;
  if (!interval) return { ok: false, error: "Pick monthly or yearly." };
  const seats = plan === "business" ? Number(b.seats ?? 1) : 1;
  if (!Number.isInteger(seats) || seats < 1 || seats > 500) return { ok: false, error: "Pick between 1 and 500 seats." };
  if (b.consent !== true) return { ok: false, error: "Tick the box to agree to renewal." };
  const termsVersion = String(b.termsVersion ?? "").trim();
  const consentHash = String(b.consentHash ?? "");
  if (!termsVersion || termsVersion.length > BARE_60 || !/^[0-9a-f]{64}$/.test(consentHash)) {
    return { ok: false, error: "Renewal terms are missing. Reload the page and try again." };
  }
  return { ok: true, plan: plan as PaidPlan, interval, seats, consent: true, termsVersion, consentHash };
}

// Maps a database error code ("HG_...: message") to a member-facing message and HTTP status.
export function dbErrorToResponse(message: string): { status: number; error: string } {
  const m = /^(HG_[A-Z_]+):\s*(.*)$/.exec(message ?? "");
  if (!m) return { status: 502, error: "Checkout could not start. Try again in a minute." };
  const status =
    m[1] === "HG_ALREADY_SUBSCRIBED" ? 409 : m[1] === "HG_PAID_PAUSED" || m[1] === "HG_PLAN_NOT_READY" ? 503 : 400;
  const text = m[2] ? m[2].charAt(0).toUpperCase() + m[2].slice(1) + "." : "Checkout could not start.";
  return { status, error: text };
}
