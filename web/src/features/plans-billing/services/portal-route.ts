import "server-only";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";
import { safeOrigin } from "../domain/billing-rules";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";

// POST -> { url } of the Stripe customer portal (TEST MODE): change card, receipts and invoices, switch
// plan (prorated), change seats, cancel at period end. Opened from Me > Manage card and receipts.
export async function portalRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const svc = supabaseService();
  if (!svc || !stripeReady()) return NextResponse.json({ error: "Billing isn't open yet." }, { status: 503 });
  const { data: customer, error } = await svc.rpc("svc_customer_for", { p_user: me.userId });
  if (error) return NextResponse.json({ error: "Could not load your billing. Try again." }, { status: 502 });
  if (!customer) return NextResponse.json({ error: "You don't have a paid plan yet." }, { status: 404 });
  try {
    const origin = safeOrigin(req.url, process.env.APP_ORIGIN);
    const portal = await stripe<{ url: string }>("POST", "/billing_portal/sessions", {
      customer: customer as string,
      return_url: `${origin}/plans`,
      ...(process.env.STRIPE_PORTAL_CONFIG_ID ? { configuration: process.env.STRIPE_PORTAL_CONFIG_ID } : {}),
    });
    return NextResponse.json({ url: portal.url });
  } catch (e) {
    console.error("billing.portal", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Could not open billing. Try again in a minute." }, { status: 502 });
  }
}
