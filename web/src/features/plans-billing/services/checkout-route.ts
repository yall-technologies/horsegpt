import "server-only";
import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { checkoutSessionParams, dbErrorToResponse, parseCheckoutBody, safeOrigin, type CheckoutContext } from "../domain/billing-rules";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";
import { StripeError } from "../domain/stripe-error";
import { getSwitches } from "@core/switches/get-switches";
import { once } from "@core/idempotency";

// POST { plan, interval: "month"|"year", seats?, consent: true, termsVersion, consentHash }
// -> { url } of a Stripe Checkout page (TEST MODE). The database checks the plan, consent, trial and
// "already subscribed" rules (horsegpt.billing_start_checkout) before Stripe is called.
export async function checkoutRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to choose a plan." }, { status: 401 });
  const idem = req.headers.get("idempotency-key")?.trim() ?? req.headers.get("Idempotency-Key")?.trim();
  if (!idem) return NextResponse.json({ error: "Idempotency-Key is required." }, { status: 400 });
  const replay = () => NextResponse.json({ error: "This checkout was already started." }, { status: 409 });
  return once({ key: idem, route: "/api/billing/checkout", userId: me.userId }, replay, () => openCheckout(req));
}

async function openCheckout(req: Request): Promise<Response> {
  // Admin flag pause_paid_signups (billing_start_checkout refuses it too).
  if ((await getSwitches()).pausePaidSignups) return NextResponse.json({ error: "New paid plans are paused for now. Check back soon." }, { status: 403 });
  const body = parseCheckoutBody(await req.json().catch(() => null));
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  const svc = supabaseService();
  if (!svc || !stripeReady()) return NextResponse.json({ error: "Paid plans aren't open yet." }, { status: 503 });

  // 1. The member's own door: records the intent and their renewal consent.
  const sb = await supabaseServer();
  const start = await sb.rpc("billing_start_checkout", {
    p_plan: body.plan,
    p_interval: body.interval,
    p_seats: body.seats,
    p_renewal_consent: true,
    p_terms_version: body.termsVersion,
    p_consent_text_hash: body.consentHash,
  });
  if (start.error) {
    const r = dbErrorToResponse(start.error.message);
    return NextResponse.json({ error: r.error }, { status: r.status });
  }
  const intentId = start.data as string;

  // 2. Server door: price, seats, trial and the Stripe customer for this intent.
  const ctxRes = await svc.rpc("svc_checkout_context", { p_intent: intentId });
  const ctx = (Array.isArray(ctxRes.data) ? ctxRes.data[0] : ctxRes.data) as CheckoutContext | undefined;
  if (ctxRes.error || !ctx) {
    const r = dbErrorToResponse(ctxRes.error?.message ?? "");
    return NextResponse.json({ error: r.error }, { status: r.status });
  }

  try {
    let customer = ctx.stripe_customer_id;
    if (!customer) {
      const c = await stripe<{ id: string }>(
        "POST",
        "/customers",
        { email: ctx.email, metadata: { account_id: ctx.account_id, app: "horsegpt" } },
        `hg-customer-${ctx.account_id}`,
      );
      const linked = await svc.rpc("svc_link_customer", { p_user: ctx.account_id, p_customer: c.id });
      customer = (linked.data as string | null) ?? c.id;
    }
    const origin = safeOrigin(req.url, process.env.APP_ORIGIN);
    const session = await stripe<{ id: string; url: string }>(
      "POST",
      "/checkout/sessions",
      checkoutSessionParams(ctx, customer, origin),
      `hg-checkout-${intentId}`,
    );
    await svc.rpc("svc_checkout_session_created", { p_intent: intentId, p_session: session.id });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    const status = e instanceof StripeError && e.status === 503 ? 503 : 502;
    console.error("billing.checkout", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Checkout could not start. Try again in a minute." }, { status });
  }
}
