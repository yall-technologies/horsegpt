import { NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase/service";
import { HANDLED_EVENTS, isInvoiceEvent, verifyStripeSignature } from "@/lib/billing/core";
import { stripe, stripeReady } from "@/lib/billing/stripe";
import { applyBarnInvoicePayment } from "@/lib/billing/barn-invoice";
import { isBarnInvoiceSession, type PaidSession } from "@/lib/invoices";
import { handleLearnEvent } from "@/lib/billing/learn-webhook";
import { handleTicketEvent } from "@/lib/billing/ticket-webhook";

export const dynamic = "force-dynamic";

type StripeEvent = { id: string; type: string; livemode: boolean; created: number; data: { object: Record<string, unknown> } };

// Stripe test webhook (endpoint we_1Un7Ut2MeX640A0insGKd5J4). Steps (BIL-25):
//  1. accept only a valid Stripe-Signature (STRIPE_WEBHOOK_SECRET; previews may also set STRIPE_WEBHOOK_SECRET_PREVIEW,
//     the signing secret of the TEST-mode endpoint that points at the preview, Kinnon 2026-12-16 06:54Z);
//  2. re-fetch the event from Stripe by id, so only Stripe's own copy is written;
//  2a. card ticket sales (metadata kind=event_ticket) and their full refunds go to lib/billing/ticket-webhook.ts and stop there;
//  2b. Learn payments, memberships, refunds and disputes go to lib/billing/learn-webhook.ts and stop there;
//  2c. a Checkout for a barn invoice (metadata kind=barn_invoice) goes to lib/billing/barn-invoice.ts instead;
//  3. hand it to horsegpt.stripe_apply_event, which records it once (duplicates answer "duplicate"),
//     refuses live mode, mirrors the subscription and keeps the member's plan and daily cap in step.
// A non-2xx answer makes Stripe retry, so database failures answer 500.
export async function POST(req: Request) {
  const raw = await req.text();
  const header = req.headers.get("stripe-signature");
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_WEBHOOK_SECRET_PREVIEW].filter((s): s is string => Boolean(s));
  const sig = secrets.map((s) => verifyStripeSignature(raw, header, s)).find((r) => r.ok) ?? { ok: false };
  if (!sig.ok) return NextResponse.json({ error: "bad signature" }, { status: 400 });

  let claimed: { id?: string; type?: string; livemode?: boolean };
  try {
    claimed = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad body" }, { status: 400 });
  }
  if (claimed.livemode) return NextResponse.json({ received: true, result: "refused_live" });
  if (!claimed.id || !/^evt_[A-Za-z0-9]{6,80}$/.test(claimed.id)) return NextResponse.json({ error: "bad event" }, { status: 400 });
  if (!claimed.type || !HANDLED_EVENTS.has(claimed.type)) return NextResponse.json({ received: true, result: "ignored" });

  const svc = supabaseService();
  if (!svc || !stripeReady()) return NextResponse.json({ error: "not configured" }, { status: 503 });

  try {
    const event = await stripe<StripeEvent>("GET", `/events/${claimed.id}`);
    // A spectator ticket bought by card: save the order once (keyed on the Checkout session), or mark it refunded.
    const ticket = await handleTicketEvent(svc, event);
    if (ticket) return NextResponse.json({ received: true, result: ticket });
    // Paid Learn content (a lesson, a video or a creator membership): its own books. Never reaches stripe_apply_event, which would change the AI plan.
    const learn = await handleLearnEvent(svc, event);
    if (learn) return NextResponse.json({ received: true, result: learn });
    // A barn or vet invoice paid by card (metadata kind=barn_invoice): mark that invoice paid, not a subscription.
    if (event.type === "checkout.session.completed" && isBarnInvoiceSession(event.data.object as PaidSession)) {
      const result = await applyBarnInvoicePayment(svc, event.data.object as PaidSession, new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(event.created * 1000)));
      return NextResponse.json({ received: true, result });
    }
    const extra = isInvoiceEvent(event.type) ? await invoiceExtras(event.data.object) : {};
    const { data, error } = await svc.rpc("stripe_apply_event", { p_event: event, p_extra: extra });
    if (error) {
      console.error("stripe.webhook apply", event.id, event.type, error.message);
      return NextResponse.json({ error: "not applied" }, { status: 500 });
    }
    return NextResponse.json({ received: true, result: data });
  } catch (e) {
    console.error("stripe.webhook", claimed.id, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

// Fee, charge and card fingerprint for an invoice (written to horsegpt.invoices). Best effort: the invoice
// row is still written without them.
async function invoiceExtras(invoice: Record<string, unknown>): Promise<Record<string, unknown>> {
  try {
    let chargeId = typeof invoice.charge === "string" ? invoice.charge : null;
    let paymentIntentId = typeof invoice.payment_intent === "string" ? invoice.payment_intent : null;
    if (!chargeId && typeof invoice.id === "string") {
      const pays = await stripe<{ data: { payment?: { payment_intent?: string; charge?: string } }[] }>("GET", "/invoice_payments", {
        invoice: invoice.id,
        limit: 1,
      });
      const p = pays.data[0]?.payment;
      chargeId = p?.charge ?? null;
      paymentIntentId = paymentIntentId ?? p?.payment_intent ?? null;
      if (!chargeId && paymentIntentId) {
        const pi = await stripe<{ latest_charge?: string }>("GET", `/payment_intents/${paymentIntentId}`);
        chargeId = pi.latest_charge ?? null;
      }
    }
    if (!chargeId) return paymentIntentId ? { payment_intent_id: paymentIntentId } : {};
    const charge = await stripe<{
      id: string;
      payment_intent?: string;
      balance_transaction?: { fee?: number } | string | null;
      payment_method_details?: { card?: { fingerprint?: string } };
    }>("GET", `/charges/${chargeId}`, { expand: ["balance_transaction"] });
    const bt = charge.balance_transaction;
    return {
      charge_id: charge.id,
      payment_intent_id: paymentIntentId ?? charge.payment_intent ?? null,
      fee_cents: bt && typeof bt === "object" && typeof bt.fee === "number" ? bt.fee : null,
      payer_fingerprint: charge.payment_method_details?.card?.fingerprint ?? null,
    };
  } catch {
    return {};
  }
}
