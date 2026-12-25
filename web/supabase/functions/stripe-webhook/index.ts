// HorseGPT stripe-webhook edge function (Deno, Supabase Edge Runtime). TEST MODE ONLY.
//
// What it does, in order:
//   1. Refuses to run if STRIPE_SECRET_KEY is a live key (sk_live_/rk_live_) or not a test key.
//   2. Checks the Stripe-Signature header with STRIPE_WEBHOOK_SECRET. A bad signature gets 400 and writes nothing.
//   3. Refuses live-mode events (livemode must be false). Nothing is written.
//   4. Re-fetches the object from Stripe by id (BIL-25) and refuses it if Stripe returns a live object.
//      For paid invoices it also fetches the charge (fee and card fingerprint, never the card number).
//   5. Hands the event to horsegpt.stripe_apply_event() with the service key. That function stores each event
//      once (by event id) and mirrors subscriptions, invoices, refunds, chargebacks and sale events.
//      An "error" result returns 500 so Stripe retries; "duplicate" returns 200.
//
// Secrets come only from the environment (Deno.env):
//   STRIPE_SECRET_KEY (sk_test_...), STRIPE_WEBHOOK_SECRET (whsec_...),
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (set by Supabase for every edge function).
// Deploy with JWT verification off (Stripe sends no Supabase JWT; the signature is the check):
//   supabase functions deploy stripe-webhook --no-verify-jwt
import {
  assertTestEvent, assertTestObject, assertTestSecretKey, assertWebhookSecret, GuardError, refetchPath,
  STRIPE_API, STRIPE_API_VERSION, verifyStripeSignature,
} from "./guard.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

// Give up on a service that has not answered by then, so this function never hangs.
const ANSWER_WAIT_MS = 10_000;

type Json = Record<string, unknown>;

function reply(status: number, body: Json): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

async function stripeGet(key: string, path: string): Promise<Json> {
  const res = await fetch(`${STRIPE_API}${path}`, {
    headers: { authorization: `Bearer ${key}`, "stripe-version": STRIPE_API_VERSION },
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  });
  const body = (await res.json()) as Json;
  if (!res.ok) throw new Error(`Stripe GET ${path.split("?")[0]} failed: ${res.status}`);
  assertTestObject(body);
  return body;
}

// For a paid invoice: charge id, payment intent, fee and card fingerprint (for the commission system's
// self-referral and same-card blocks). Best effort; missing pieces stay null.
async function invoiceExtras(key: string, invoice: Json): Promise<Json> {
  const extra: Json = {};
  let pi = typeof invoice.payment_intent === "string" ? invoice.payment_intent : null;
  let chargeId = typeof invoice.charge === "string" ? invoice.charge : null;
  if (pi) extra.payment_intent_id = pi;
  try {
    if (!chargeId && pi) {
      const intent = await stripeGet(key, `/payment_intents/${pi}`);
      chargeId = typeof intent.latest_charge === "string" ? intent.latest_charge : null;
    }
    if (chargeId) {
      const charge = await stripeGet(key, `/charges/${chargeId}?expand[]=balance_transaction`);
      extra.charge_id = chargeId;
      const bt = charge.balance_transaction as Json | null;
      if (bt && typeof bt.fee === "number") extra.fee_cents = bt.fee;
      const card = ((charge.payment_method_details as Json | undefined)?.card ?? null) as Json | null;
      if (card && typeof card.fingerprint === "string") extra.payer_fingerprint = card.fingerprint;
      if (!pi && typeof charge.payment_intent === "string") { pi = charge.payment_intent; extra.payment_intent_id = pi; }
    }
  } catch (_e) {
    // the invoice is still recorded; fee and fingerprint can be filled by a later notice
  }
  return extra;
}

async function serviceRpc(fn: string, args: Json): Promise<unknown> {
  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) throw new GuardError("no_supabase", "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set");
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: service, authorization: `Bearer ${service}`, "content-type": "application/json",
      "content-profile": "horsegpt", "accept-profile": "horsegpt",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  });
  if (!res.ok) throw new Error(`${fn} failed: ${res.status}`);
  return await res.json().catch(() => null);
}

async function applyEvent(event: Json, extra: Json): Promise<string> {
  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) throw new GuardError("no_supabase", "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set");
  const res = await fetch(`${url}/rest/v1/rpc/stripe_apply_event`, {
    method: "POST",
    headers: {
      apikey: service, authorization: `Bearer ${service}`, "content-type": "application/json",
      "content-profile": "horsegpt", "accept-profile": "horsegpt",
    },
    body: JSON.stringify({ p_event: event, p_extra: extra }),
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  });
  if (!res.ok) throw new Error(`apply failed: ${res.status}`);
  return String(await res.json());
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply(405, { error: "POST only" });
  let key: string, secret: string;
  try {
    key = assertTestSecretKey(Deno.env.get("STRIPE_SECRET_KEY"));
    secret = assertWebhookSecret(Deno.env.get("STRIPE_WEBHOOK_SECRET"));
  } catch (e) {
    // misconfigured (or a live key): accept nothing
    return reply(500, { error: e instanceof GuardError ? e.code : "config" });
  }
  const raw = await req.text();
  try {
    await verifyStripeSignature(raw, req.headers.get("stripe-signature"), secret, Math.floor(Date.now() / 1000));
  } catch (e) {
    return reply(400, { error: e instanceof GuardError ? e.code : "bad_signature" });
  }
  let event: Json;
  try {
    event = JSON.parse(raw) as Json;
    assertTestEvent(event);
  } catch (e) {
    return reply(400, { error: e instanceof GuardError ? e.code : "bad_event" });
  }
  const type = String(event.type);
  const obj = (event.data as Json).object as Json;
  const path = refetchPath(type, obj.id);
  if (!path) return reply(200, { result: "ignored" });
  let extra: Json = {};
  try {
    const fresh = await stripeGet(key, path);
    event = { ...event, data: { ...(event.data as Json), object: fresh } };
    if (type === "invoice.paid" || type === "invoice.payment_succeeded") extra = await invoiceExtras(key, fresh);
    if (type === "charge.refunded") {
      const refunds = (fresh.refunds as Json | undefined)?.data;
      if (Array.isArray(refunds)) extra.refunds = refunds;
    }
  } catch (e) {
    if (e instanceof GuardError) return reply(400, { error: e.code });
    return reply(502, { error: "stripe_fetch_failed" }); // Stripe retries
  }
  // Featured market ads are one-time payments outside the plan tables: mark the order paid and stop here.
  const fresh = (event.data as Json).object as Json;
  const meta = (fresh.metadata ?? {}) as Json;
  if (type === "checkout.session.completed" && meta.kind === "featured_ad" && typeof meta.feature_order_id === "string") {
    if (fresh.payment_status !== "paid") return reply(200, { result: "featured_ad_unpaid" });
    try {
      await serviceRpc("svc_feature_order_paid", { p_order: meta.feature_order_id, p_stripe_session_id: String(fresh.id) });
      return reply(200, { result: "featured_ad_paid" });
    } catch (_e) {
      return reply(500, { error: "apply_failed" }); // Stripe retries; the function is safe to repeat
    }
  }
  try {
    const result = await applyEvent(event, extra);
    if (result.startsWith("error")) return reply(500, { error: "apply_failed" });
    return reply(200, { result });
  } catch (_e) {
    return reply(500, { error: "apply_failed" });
  }
});
