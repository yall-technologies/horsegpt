import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { verifyStripeSignature } from "../domain/billing-rules";
import { checkoutSale } from "../domain/checkout-sale";
import { commissionMessage } from "../domain/commission-message";
import { isConnectEvent, webhookDedupeKey } from "../domain/lane4-webhook";
import { webhookBackoffSeconds, webhookShouldDeadLetter } from "../domain/lane4-backoff";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";
import { rememberIdempotency } from "@core/idempotency";

const DEFAULT_BACKOFF_BASE_SECONDS = 2;
const DEFAULT_MAX_ATTEMPTS = 8;

type StripeEvent = {
  id: string; type: string; livemode: boolean; account?: string; data: { object: Record<string, unknown> };
};

/** A seller account nobody here has: Stripe is not asked, nothing is counted, and staff get an alert. It fails, so Stripe sends it again. */
async function refuseUnknownSeller(svc: NonNullable<ReturnType<typeof supabaseService>>, account: string) {
  const known = await svc.rpc("svc_seller_account_known", { p_account: account });
  if (known.error) throw new Error(known.error.message);
  if (known.data !== true) throw new Error("unknown seller account");
}

// Canonical signed Stripe webhook for Platform and Connect. Dedupes webhook_events, dead-letters via event_dlq.
export async function stripeConnectWebhookRoute(req: Request) {
  const raw = await req.text();
  const header = req.headers.get("stripe-signature");
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_CONNECT_WEBHOOK_SECRET, process.env.STRIPE_WEBHOOK_SECRET_PREVIEW]
    .filter((s): s is string => Boolean(s));
  const sig = secrets.map((s) => verifyStripeSignature(raw, header, s)).find((r) => r.ok) ?? { ok: false };
  if (!sig.ok) return NextResponse.json({ error: "bad signature" }, { status: 400 });

  let claimed: { id?: string; type?: string; livemode?: boolean; account?: string };
  try { claimed = JSON.parse(raw); } catch { return NextResponse.json({ error: "bad body" }, { status: 400 }); }
  const allowLive = process.env.STRIPE_MODE === "live";
  if (claimed.livemode && !allowLive) return NextResponse.json({ received: true, result: "refused_live" });
  if (!claimed.id || !/^evt_[A-Za-z0-9]{6,80}$/.test(claimed.id)) return NextResponse.json({ error: "bad event" }, { status: 400 });
  if (claimed.account && !/^acct_[A-Za-z0-9]{6,80}$/.test(claimed.account)) return NextResponse.json({ error: "bad account" }, { status: 400 });

  const svc = supabaseService();
  if (!svc || !stripeReady()) return NextResponse.json({ error: "not configured" }, { status: 503 });

  const dedupe = webhookDedupeKey("stripe", claimed.id);
  const existing = await svc.from("webhook_events").select("id, status, account").eq("event_id", claimed.id).maybeSingle();
  if (existing.data && existing.data.status !== "failed") {
    return NextResponse.json({ received: true, result: "duplicate" });
  }
  // Staff can run a failed notice again without naming the seller, so the seller is remembered with the notice.
  const seller = claimed.account ?? existing.data?.account ?? undefined;
  if (!existing.data) {
    const inserted = await svc.from("webhook_events").insert({
      provider: claimed.account ? "stripe_connect" : "stripe",
      event_id: claimed.id,
      account: seller ?? null,
      payload_hash: dedupe,
      status: "received",
    });
    if (inserted.error?.code === "23505") {
      const raced = await svc.from("webhook_events").select("status").eq("event_id", claimed.id).maybeSingle();
      if (raced.data?.status !== "failed") {
        return NextResponse.json({ received: true, result: "duplicate" });
      }
    } else if (inserted.error) {
      return NextResponse.json({ error: "failed" }, { status: 500 });
    }
  }

  try {
    if (seller) await refuseUnknownSeller(svc, seller);
    const event = await stripe<StripeEvent>("GET", `/events/${claimed.id}`, {}, undefined, seller);
    if (event.livemode && !allowLive) return NextResponse.json({ received: true, result: "refused_live" });
    const connect = isConnectEvent(event.type, event.account ?? seller);
    const checkout = checkoutSale(event);
    const tell = commissionMessage(event, event.account ?? seller);
    if (tell) {
      const enq = await svc.rpc("lane4_enqueue_outbox", { p_kind: tell.kind, p_dedupe: tell.key, p_payload: { stripe_id: tell.ref, event_id: event.id, connect } });
      if (enq.error) throw new Error(enq.error.message);
    }
    const upd = await svc.from("webhook_events").update({ status: "processed" }).eq("event_id", claimed.id);
    if (upd.error) throw new Error(upd.error.message);
    await rememberIdempotency(dedupe, "/api/webhooks/stripe", null);
    return NextResponse.json({ received: true, result: connect ? "connect" : "platform", ...(typeof checkout === "string" ? { payment: checkout } : {}) });
  } catch (e) {
    const row = await svc.from("webhook_events").select("id, attempts").eq("event_id", claimed.id).maybeSingle();
    if (row.data?.id) {
      const attempts = (typeof row.data.attempts === "number" ? row.data.attempts : 0) + 1;
      const baseSeconds = DEFAULT_BACKOFF_BASE_SECONDS;
      const maxAttempts = DEFAULT_MAX_ATTEMPTS;
      const wait = webhookBackoffSeconds(attempts, baseSeconds, maxAttempts);
      const deadLetter = webhookShouldDeadLetter(attempts, maxAttempts);
      await svc.rpc("lane4_webhook_fail", {
        p_id: row.data.id,
        p_error: `${deadLetter ? "DLQ" : `retry_in_${wait}s`}: ${e instanceof Error ? e.message : "failed"}`,
      });
    }
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
