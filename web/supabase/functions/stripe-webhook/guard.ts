// Pure guard logic shared by the stripe-webhook and stripe-checkout edge functions.
// No network, no Deno APIs: unit-tested with node in supabase/test/rls_billing_admin.mjs.
// Rule (Kinnon): Stripe runs in TEST MODE only. Live keys and live events are refused.

export const STRIPE_API = "https://api.stripe.com/v1";
// Pinned so the objects re-fetched from Stripe always have the same shape.
export const STRIPE_API_VERSION = "2024-06-20";
export const SIGNATURE_TOLERANCE_SECONDS = 300;

export class GuardError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

// STRIPE_SECRET_KEY must be a TEST secret key. Live keys (sk_live_, rk_live_) and anything else are refused.
export function assertTestSecretKey(key: string | undefined | null): string {
  if (typeof key !== "string" || key.trim() === "") {
    throw new GuardError("no_key", "STRIPE_SECRET_KEY is not set");
  }
  const k = key.trim();
  if (/^(sk|rk|pk)_live_/.test(k)) {
    throw new GuardError("live_key", "A live Stripe key is set; HorseGPT runs Stripe in test mode only");
  }
  if (!/^sk_test_[A-Za-z0-9]{10,}$/.test(k)) {
    throw new GuardError("not_test_key", "STRIPE_SECRET_KEY must be a test secret key (sk_test_...)");
  }
  return k;
}

export function assertWebhookSecret(secret: string | undefined | null): string {
  if (typeof secret !== "string" || !/^whsec_[A-Za-z0-9+/=_-]{10,}$/.test(secret.trim())) {
    throw new GuardError("no_webhook_secret", "STRIPE_WEBHOOK_SECRET is missing or not a whsec_ secret");
  }
  return secret.trim();
}

export function parseSignatureHeader(header: string | null | undefined): { t: number; v1: string[] } {
  if (!header) throw new GuardError("no_signature", "Missing Stripe-Signature header");
  let t = NaN;
  const v1: string[] = [];
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === "t") t = Number(v);
    else if (k === "v1" && /^[0-9a-f]{64}$/.test(v)) v1.push(v);
  }
  if (!Number.isInteger(t) || t <= 0 || v1.length === 0) {
    throw new GuardError("bad_signature", "Malformed Stripe-Signature header");
  }
  return { t, v1 };
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

// Builds a Stripe-Signature header for a body (used by tests and by `stripe trigger`-style local checks).
export async function signPayload(rawBody: string, secret: string, t: number): Promise<string> {
  return `t=${t},v1=${await hmacSha256Hex(secret, `${t}.${rawBody}`)}`;
}

// Stripe's scheme: HMAC-SHA256 over "<t>.<raw body>" with the endpoint secret; any v1 may match;
// the timestamp must be within the tolerance. Throws GuardError when anything is wrong.
export async function verifyStripeSignature(
  rawBody: string, header: string | null | undefined, secret: string, nowSeconds: number,
  toleranceSeconds = SIGNATURE_TOLERANCE_SECONDS,
): Promise<true> {
  const { t, v1 } = parseSignatureHeader(header);
  if (Math.abs(nowSeconds - t) > toleranceSeconds) {
    throw new GuardError("stale_signature", "Stripe-Signature timestamp is outside the tolerance");
  }
  const expected = await hmacSha256Hex(secret, `${t}.${rawBody}`);
  if (!v1.some((sig) => constantTimeEqual(sig, expected))) {
    throw new GuardError("bad_signature", "Stripe signature does not match");
  }
  return true;
}

// A parsed event must look like a Stripe event and must be a TEST event (livemode exactly false).
export function assertTestEvent(event: unknown): { id: string; type: string; livemode: false } {
  const e = event as { id?: unknown; type?: unknown; livemode?: unknown; data?: { object?: unknown } } | null;
  if (!e || typeof e !== "object" || typeof e.id !== "string" || !/^evt_[A-Za-z0-9]{6,80}$/.test(e.id)
      || typeof e.type !== "string" || !e.data || typeof e.data.object !== "object" || e.data.object === null) {
    throw new GuardError("bad_event", "Not a Stripe event");
  }
  if (e.livemode !== false) {
    throw new GuardError("live_event", "Live-mode Stripe events are refused; HorseGPT runs in test mode only");
  }
  return { id: e.id, type: e.type, livemode: false };
}

// Any object re-fetched from Stripe must also be a test-mode object.
export function assertTestObject(obj: unknown): void {
  const o = obj as { livemode?: unknown } | null;
  if (!o || typeof o !== "object" || o.livemode !== false) {
    throw new GuardError("live_object", "Stripe returned a live-mode object; refused");
  }
}

const ID_PATTERNS: Record<string, RegExp> = {
  invoice: /^in_[A-Za-z0-9]{6,80}$/,
  charge: /^ch_[A-Za-z0-9]{6,80}$/,
  subscription: /^sub_[A-Za-z0-9]{6,80}$/,
  dispute: /^(dp|du)_[A-Za-z0-9]{6,80}$/,
  refund: /^(re|pyr)_[A-Za-z0-9]{6,80}$/,
  checkout_session: /^cs_(test_)?[A-Za-z0-9]{6,120}$/,
};

// BIL-25: the server fetches the object from Stripe by id before writing anything. Returns the API path to
// GET for an event, or null when the event type is not applied.
export function refetchPath(type: string, objectId: unknown): string | null {
  const id = typeof objectId === "string" ? objectId : "";
  const ok = (kind: string) => ID_PATTERNS[kind].test(id);
  if (type.startsWith("invoice.") && ok("invoice")) return `/invoices/${id}`;
  if (type === "charge.refunded" && ok("charge")) return `/charges/${id}?expand[]=refunds`;
  if (type.startsWith("charge.dispute.") && ok("dispute")) return `/disputes/${id}`;
  if ((type.startsWith("refund.") || type === "charge.refund.updated") && ok("refund")) return `/refunds/${id}`;
  if (type.startsWith("customer.subscription.") && ok("subscription")) return `/subscriptions/${id}`;
  if (type === "checkout.session.completed" && ok("checkout_session")) return `/checkout/sessions/${id}`;
  return null;
}

// application/x-www-form-urlencoded with Stripe's bracket nesting: {a:{b:[{c:1}]}} -> a[b][0][c]=1
export function formEncode(obj: Record<string, unknown>, prefix = ""): string {
  const out: string[] = [];
  const walk = (val: unknown, key: string) => {
    if (val === undefined || val === null) return;
    if (Array.isArray(val)) val.forEach((v, i) => walk(v, `${key}[${i}]`));
    else if (typeof val === "object") for (const [k, v] of Object.entries(val as Record<string, unknown>)) walk(v, `${key}[${k}]`);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`);
  };
  for (const [k, v] of Object.entries(obj)) walk(v, prefix ? `${prefix}[${k}]` : k);
  return out.join("&");
}

export type CheckoutContext = {
  intent_id: string; account_id: string; email: string | null; plan_slug: string; billing_interval: string;
  stripe_price_id: string | null; seats: number; trial_days: number; stripe_customer_id: string | null;
  allow_promo_codes: boolean;
};

// Stripe Checkout session parameters for a checkout intent (BIL-12, BIL-14, BIL-19, BIL-22, BIL-32).
export function checkoutSessionParams(ctx: CheckoutContext, appUrl: string): Record<string, unknown> {
  if (!ctx.stripe_price_id || !/^price_[A-Za-z0-9]{6,80}$/.test(ctx.stripe_price_id)) {
    throw new GuardError("plan_not_ready", "This plan has no Stripe test price yet");
  }
  if (!ctx.stripe_customer_id || !/^cus_[A-Za-z0-9]{6,80}$/.test(ctx.stripe_customer_id)) {
    throw new GuardError("no_customer", "No Stripe customer for this account");
  }
  if (!/^https:\/\/[^\s]+$/.test(appUrl) && !/^http:\/\/localhost(:\d+)?$/.test(appUrl)) {
    throw new GuardError("bad_app_url", "APP_URL must be https (or http://localhost)");
  }
  const base = appUrl.replace(/\/+$/, "");
  const meta = { intent_id: ctx.intent_id, account_id: ctx.account_id, plan_slug: ctx.plan_slug };
  const params: Record<string, unknown> = {
    mode: "subscription",
    customer: ctx.stripe_customer_id,
    client_reference_id: ctx.intent_id,
    line_items: [{ price: ctx.stripe_price_id, quantity: Math.max(1, Math.floor(ctx.seats || 1)) }],
    subscription_data: { metadata: meta, ...(ctx.trial_days > 0 ? { trial_period_days: ctx.trial_days } : {}) },
    metadata: meta,
    automatic_tax: { enabled: true },
    customer_update: { address: "auto", name: "auto" },
    allow_promotion_codes: ctx.allow_promo_codes ? true : undefined,
    success_url: `${base}/me/plan?checkout=done`,
    cancel_url: `${base}/plans?checkout=cancelled`,
  };
  return params;
}

export function bearerToken(header: string | null | undefined): string | null {
  const m = /^Bearer\s+(.+)$/i.exec(header ?? "");
  return m ? m[1].trim() : null;
}
