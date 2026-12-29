import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { HANDLED_EVENTS, isInvoiceEvent, verifyStripeSignature } from "../domain/billing-rules";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";
import { applyBarnInvoicePayment } from "./apply-barn-invoice-payment";
import { invoiceExtras } from "./invoice-extras";
import { isBarnInvoiceSession, type PaidSession } from "@/lib/invoices";
import { handleLearnEvent } from "./handle-learn-event";
import { handleEventPayment } from "@features/events-entries/server";
import { handleTicketEvent } from "./handle-ticket-event";
import { isHoldSession, type HoldSession } from "../domain/card-hold";
import { confirmCardHold } from "./confirm-card-hold";
import { handleGiftEvent } from "./handle-gift-event";
import { paidLate } from "../domain/gift-from-session";
import { sendAgain } from "../domain/notice-result";
import { rememberIdempotency } from "@core/idempotency";

const BARE_1000 = 1000;
type Svc = NonNullable<ReturnType<typeof supabaseService>>;
type StripeEvent = { id: string; type: string; livemode: boolean; created: number; data: { object: Record<string, unknown> } };

// Stripe test webhook (endpoint we_1Un7Ut2MeX640A0insGKd5J4). Steps (BIL-25):
//  1. accept only a valid Stripe-Signature (STRIPE_WEBHOOK_SECRET; previews may also set STRIPE_WEBHOOK_SECRET_PREVIEW,
//     the signing secret of the TEST-mode endpoint that points at the preview, Kinnon 2026-12-16 06:54Z);
//  2. re-fetch the event from Stripe by id, so only Stripe's own copy is written;
//  2a. card ticket sales (metadata kind=event_ticket) and their full refunds go to handle-ticket-event.ts and stop there;
//  2b. Learn payments, memberships, refunds and disputes go to handle-learn-event.ts and stop there;
//  2b2. a gift to a fundraiser (metadata donation_id) goes to handle-gift-event.ts and stops there;
//  2b3. checkout.session.async_payment_succeeded (a bank debit that cleared) is read by 2a to 2c as a finished Checkout;
//  2c. a Checkout for a barn invoice (metadata kind=barn_invoice) goes to apply-barn-invoice-payment.ts instead;
//  2d. a card hold for an online sale (metadata kind=auction_hold) is recorded by confirm-card-hold.ts and stops there;
//  3. hand it to horsegpt.stripe_apply_event, which records it once (duplicates answer "duplicate"),
//     refuses live mode, mirrors the subscription and keeps the member's plan and daily cap in step.
// A non-2xx answer makes Stripe retry, so database failures answer 500.
export async function stripeWebhookRoute(req: Request) {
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
  await rememberIdempotency(claimed.id, "/api/stripe/webhook", null);
  if (!claimed.type || !HANDLED_EVENTS.has(claimed.type)) return NextResponse.json({ received: true, result: "ignored" });

  const svc = supabaseService();
  if (!svc || !stripeReady()) return NextResponse.json({ error: "not configured" }, { status: 503 });

  let seen: StripeEvent | null = null;
  try {
    const event = await stripe<StripeEvent>("GET", `/events/${claimed.id}`);
    seen = event;
    const own = await ownBooks(svc, paidLate(event));
    if (own) {
      await svc.rpc("svc_notice_settled", { p_event: event.id, p_result: own });
      return NextResponse.json({ received: true, result: own });
    }
    const extra = isInvoiceEvent(event.type) ? await invoiceExtras(event.data.object) : {};
    const { data, error } = await svc.rpc("stripe_apply_event", { p_event: event, p_extra: extra });
    if (error) throw new Error(`apply: ${error.message}`);
    // The database keeps the reason and answers "error: ..."; Stripe must hear that as a failure or it never sends it again.
    if (sendAgain(data, event.created)) return NextResponse.json({ error: "not applied", result: data }, { status: 500 });
    return NextResponse.json({ received: true, result: data });
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    console.error("stripe.webhook", claimed.id, why);
    if (seen) await svc.rpc("svc_notice_failed", { p_event: seen, p_error: why });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

/** Payments with their own books. None of these may reach stripe_apply_event, which would change the member's AI plan. */
async function ownBooks(svc: Svc, event: StripeEvent): Promise<string | null> {
  // A spectator ticket bought by card: save the order once (keyed on the Checkout session), or mark it refunded.
  const ticket = await handleTicketEvent(svc, event);
  if (ticket) return ticket;
  // Entry fees and extras a member paid by card for a show.
  const entry = await handleEventPayment(svc, event);
  if (entry) return entry;
  // A gift to a fundraiser: count it now, whether or not the giver comes back to the thank-you page.
  const gift = await handleGiftEvent(event);
  if (gift) return gift;
  // Paid Learn content: a lesson, a video or a creator membership.
  const learn = await handleLearnEvent(svc, event);
  if (learn) return learn;
  // A card hold for an online sale: record the hold; no plan changes.
  if (event.type === "checkout.session.completed" && isHoldSession(event.data.object as HoldSession)) {
    return (await confirmCardHold(String(event.data.object.id))) ? "auction_hold" : "auction_hold_not_held";
  }
  // A barn or vet invoice paid by card (metadata kind=barn_invoice): mark that invoice paid, not a subscription.
  if (event.type !== "checkout.session.completed" || !isBarnInvoiceSession(event.data.object as PaidSession)) return null;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(event.created * BARE_1000));
  return applyBarnInvoicePayment(svc, event.data.object as PaidSession, day);
}
