// HorseGPT stripe-checkout edge function (Deno, Supabase Edge Runtime). TEST MODE ONLY.
//
// POST JSON {action, ...} with the member's Supabase session as "Authorization: Bearer <jwt>".
//   checkout   {plan, interval: "month"|"year", seats, renewal_consent: true, terms_version, consent_text_hash}
//              -> {url} of a Stripe Checkout page (the member ticked the separate renewal box; BIL-14)
//   portal     -> {url} of the Stripe customer portal (card, receipts, invoices, plan switch; BIL-12, BIL-20)
//   cancel     -> cancels at the end of the paid period (one click from Me, Plan; BIL-13)
//   resume     -> undoes a pending cancel
//   set_seats  {subscription_id, seats} -> Business owner changes seat count (prorated by Stripe; BIL-23)
//   refund     {invoice_id, amount_cents, reason} -> admin refund in Stripe test mode (ADM-15)
//   featured_ad {order_id} -> {url} of a one-time Stripe Checkout page for a featured market ad (7 or 30 days).
//              The order was made by horsegpt.feature_listing_start; the webhook marks it paid.
//   process_jobs (service key only) -> cancels at once the plans of frozen, banned or deleted accounts (BIL-31)
// Every member/admin rule is checked in the database (the RPCs are called with the caller's own JWT);
// Stripe-only steps use STRIPE_SECRET_KEY, which must be a TEST key (sk_test_...) or nothing runs.
//
// Secrets come only from the environment (Deno.env):
//   STRIPE_SECRET_KEY (sk_test_...), APP_URL (https://... the site, for return links),
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (set by Supabase).
import {
  assertTestObject, assertTestSecretKey, bearerToken, type CheckoutContext, checkoutSessionParams, constantTimeEqual,
  formEncode, GuardError, STRIPE_API, STRIPE_API_VERSION,
} from "../stripe-webhook/guard.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

// Give up on a service that has not answered by then, so this function never hangs.
const ANSWER_WAIT_MS = 10_000;

type Json = Record<string, unknown>;

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new GuardError("config", `${name} is not set`);
  return v;
}

function cors(): Record<string, string> {
  return {
    "access-control-allow-origin": Deno.env.get("APP_URL") ?? "",
    "access-control-allow-headers": "authorization, content-type, apikey",
    "access-control-allow-methods": "POST, OPTIONS",
  };
}

function reply(status: number, body: Json): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...cors() } });
}

async function stripe(key: string, method: "GET" | "POST" | "DELETE", path: string, params?: Json,
                      idempotencyKey?: string): Promise<Json> {
  const headers: Record<string, string> = { authorization: `Bearer ${key}`, "stripe-version": STRIPE_API_VERSION };
  if (params) headers["content-type"] = "application/x-www-form-urlencoded";
  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
  const res = await fetch(`${STRIPE_API}${path}`, { method, headers, body: params ? formEncode(params) : undefined, signal: AbortSignal.timeout(ANSWER_WAIT_MS) });
  const body = (await res.json()) as Json;
  if (!res.ok) {
    const msg = ((body.error as Json | undefined)?.message as string | undefined) ?? `Stripe ${res.status}`;
    throw new GuardError("stripe", msg);
  }
  assertTestObject(body);
  return body;
}

// Calls a horsegpt RPC either as the signed-in caller (their JWT) or with the service key.
async function rpc(fn: string, args: Json, jwt: string | null): Promise<unknown> {
  const url = env("SUPABASE_URL");
  const service = env("SUPABASE_SERVICE_ROLE_KEY");
  const apikey = jwt ? env("SUPABASE_ANON_KEY") : service;
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey, authorization: `Bearer ${jwt ?? service}`, "content-type": "application/json",
      "content-profile": "horsegpt", "accept-profile": "horsegpt",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (body as Json | null)?.message ?? `rpc ${fn} failed`;
    throw new GuardError(res.status === 401 || res.status === 403 ? "forbidden" : "rpc", String(msg));
  }
  return body;
}

// Reads rows the caller may see (their JWT, row security on).
async function selectAs(jwt: string, table: string, query: string): Promise<Json[]> {
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/${table}?${query}`, {
    headers: { apikey: env("SUPABASE_ANON_KEY"), authorization: `Bearer ${jwt}`, "accept-profile": "horsegpt" },
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  });
  if (!res.ok) throw new GuardError(res.status === 401 || res.status === 403 ? "forbidden" : "rpc", `read ${table} failed`);
  return (await res.json()) as Json[];
}

async function callerId(jwt: string): Promise<string> {
  const res = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, {
    headers: { apikey: env("SUPABASE_ANON_KEY"), authorization: `Bearer ${jwt}` },
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  });
  if (!res.ok) throw new GuardError("forbidden", "Sign in first");
  const u = (await res.json()) as Json;
  return String(u.id);
}

async function handle(action: string, input: Json, jwt: string | null, key: string): Promise<Json> {
  const appUrl = env("APP_URL").replace(/\/+$/, "");
  if (action === "process_jobs") {
    // service key only: compare the bearer token with the service key
    if (!jwt || !constantTimeEqual(jwt, env("SUPABASE_SERVICE_ROLE_KEY"))) throw new GuardError("forbidden", "Service only");
    const jobs = (await rpc("svc_pending_jobs", {}, null)) as Json[];
    let done = 0;
    for (const j of jobs) {
      try {
        await stripe(key, "DELETE", `/subscriptions/${j.stripe_subscription_id}`, undefined, `cancel-${j.id}`);
        await rpc("svc_job_done", { p_id: j.id, p_error: null }, null);
        done++;
      } catch (e) {
        await rpc("svc_job_done", { p_id: j.id, p_error: (e as Error).message }, null);
      }
    }
    return { jobs: jobs.length, done };
  }
  if (!jwt) throw new GuardError("forbidden", "Sign in first");

  if (action === "checkout") {
    const intent = (await rpc("billing_start_checkout", {
      p_plan: input.plan, p_interval: input.interval, p_seats: input.seats ?? 1,
      p_renewal_consent: input.renewal_consent === true, p_terms_version: input.terms_version,
      p_consent_text_hash: input.consent_text_hash,
    }, jwt)) as string;
    const rows = (await rpc("svc_checkout_context", { p_intent: intent }, null)) as CheckoutContext[];
    const ctx = rows[0];
    if (!ctx) throw new GuardError("rpc", "Checkout expired; try again");
    if (!ctx.stripe_customer_id) {
      const cust = await stripe(key, "POST", "/customers",
        { email: ctx.email ?? undefined, metadata: { account_id: ctx.account_id } }, `customer-${ctx.account_id}`);
      ctx.stripe_customer_id = (await rpc("svc_link_customer", { p_user: ctx.account_id, p_customer: cust.id }, null)) as string;
    }
    const session = await stripe(key, "POST", "/checkout/sessions", checkoutSessionParams(ctx, appUrl), `checkout-${intent}`);
    await rpc("svc_checkout_session_created", { p_intent: intent, p_session: session.id }, null);
    return { url: session.url };
  }

  if (action === "featured_ad") {
    const orderId = String(input.order_id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new GuardError("bad_input", "order_id is required");
    const [order] = await selectAs(jwt, "listing_feature_orders", `id=eq.${orderId}&select=id,listing_id,days,amount_cents,status`);
    if (!order) throw new GuardError("forbidden", "Not your order");
    if (order.status !== "pending") throw new GuardError("bad_input", "This order is already paid or cancelled");
    const [listing] = await selectAs(jwt, "listings", `id=eq.${order.listing_id}&select=title`);
    const days = Number(order.days);
    const session = await stripe(key, "POST", "/checkout/sessions", {
      mode: "payment",
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: Number(order.amount_cents),
        product_data: { name: `Featured ad, ${days} days`, description: String(listing?.title ?? "Market ad").slice(0, 200) } } }],
      metadata: { feature_order_id: orderId, kind: "featured_ad" },
      payment_intent_data: { metadata: { feature_order_id: orderId, kind: "featured_ad" } },
      success_url: `${appUrl}/market/mine?featured=1`,
      cancel_url: `${appUrl}/market/mine?featured=0`,
    }, `featured-${orderId}`);
    return { url: session.url };
  }

  if (action === "portal") {
    const uid = await callerId(jwt);
    const customer = (await rpc("svc_customer_for", { p_user: uid }, null)) as string | null;
    if (!customer) throw new GuardError("no_customer", "No billing account yet");
    const s = await stripe(key, "POST", "/billing_portal/sessions", { customer, return_url: `${appUrl}/me/plan` });
    return { url: s.url };
  }

  if (action === "cancel" || action === "resume") {
    const subs = (await rpc(action === "cancel" ? "billing_request_cancel" : "billing_request_resume", {}, jwt)) as Json[];
    const out: Json[] = [];
    for (const s of subs) {
      const r = await stripe(key, "POST", `/subscriptions/${s.stripe_subscription_id}`,
        { cancel_at_period_end: action === "cancel" ? "true" : "false" });
      out.push({ subscription_id: s.subscription_id, ends_at: r.cancel_at_period_end ? r.current_period_end : null });
    }
    return { subscriptions: out };
  }

  if (action === "set_seats") {
    const seats = Number(input.seats);
    const subId = (await rpc("team_check_seat_change", { p_sub: input.subscription_id, p_seats: seats }, jwt)) as string;
    const sub = await stripe(key, "GET", `/subscriptions/${subId}`);
    const item = ((sub.items as Json).data as Json[])[0];
    await stripe(key, "POST", `/subscriptions/${subId}`,
      { items: [{ id: item.id, quantity: seats }], proration_behavior: "create_prorations" });
    return { seats };
  }

  if (action === "refund") {
    const rows = (await rpc("admin_request_refund", {
      p_invoice: input.invoice_id, p_amount_cents: input.amount_cents, p_reason: input.reason,
    }, jwt)) as Json[];
    const r = rows[0];
    const params: Json = { amount: r.amount_cents, metadata: { refund_request_id: r.refund_id } };
    if (r.stripe_charge_id) params.charge = r.stripe_charge_id; else params.payment_intent = r.stripe_payment_intent_id;
    const refund = await stripe(key, "POST", "/refunds", params, `refund-${r.refund_id}`);
    return { refund_id: r.refund_id, stripe_status: refund.status };
  }

  throw new GuardError("bad_action", "Unknown action");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
  if (req.method !== "POST") return reply(405, { error: "POST only" });
  let key: string;
  try {
    key = assertTestSecretKey(Deno.env.get("STRIPE_SECRET_KEY"));
  } catch (e) {
    return reply(500, { error: e instanceof GuardError ? e.code : "config" });
  }
  let input: Json;
  try {
    input = (await req.json()) as Json;
  } catch {
    return reply(400, { error: "bad_json" });
  }
  try {
    const out = await handle(String(input.action ?? ""), input, bearerToken(req.headers.get("authorization")), key);
    return reply(200, out);
  } catch (e) {
    if (e instanceof GuardError) {
      const status = e.code === "forbidden" ? 403 : e.code === "config" ? 500 : 400;
      return reply(status, { error: e.code, message: e.message });
    }
    return reply(500, { error: "server" });
  }
});
