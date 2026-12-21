import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { verifyStripeSignature } from "../domain/billing-rules";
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

  const svc = supabaseService();
  if (!svc || !stripeReady()) return NextResponse.json({ error: "not configured" }, { status: 503 });

  const dedupe = webhookDedupeKey("stripe", claimed.id);
  const existing = await svc.from("webhook_events").select("id, status").eq("event_id", claimed.id).maybeSingle();
  if (existing.data && existing.data.status !== "failed") {
    return NextResponse.json({ received: true, result: "duplicate" });
  }
  if (!existing.data) {
    const inserted = await svc.from("webhook_events").insert({
      provider: claimed.account ? "stripe_connect" : "stripe",
      event_id: claimed.id,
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
    const event = await stripe<StripeEvent>("GET", `/events/${claimed.id}`);
    if (event.livemode && !allowLive) return NextResponse.json({ received: true, result: "refused_live" });
    const connect = isConnectEvent(event.type, event.account ?? claimed.account);
    if (event.type === "checkout.session.completed" || event.type === "invoice.paid") {
      const enq = await svc.rpc("lane4_enqueue_outbox", {
        p_kind: event.type === "invoice.paid" ? "subscription_renewed" : "sale_paid",
        p_dedupe: dedupe,
        p_payload: { stripe_id: event.id, connect },
      });
      if (enq.error) throw new Error(enq.error.message);
    }
    if (event.type === "charge.refunded") {
      const enq = await svc.rpc("lane4_enqueue_outbox", { p_kind: "refund", p_dedupe: `refund-${event.id}`, p_payload: { stripe_id: event.id } });
      if (enq.error) throw new Error(enq.error.message);
    }
    if (event.type === "charge.dispute.created") {
      const enq = await svc.rpc("lane4_enqueue_outbox", { p_kind: "chargeback", p_dedupe: `cb-${event.id}`, p_payload: { stripe_id: event.id } });
      if (enq.error) throw new Error(enq.error.message);
    }
    const upd = await svc.from("webhook_events").update({ status: "processed" }).eq("event_id", claimed.id);
    if (upd.error) throw new Error(upd.error.message);
    await rememberIdempotency(dedupe, "/api/webhooks/stripe", null);
    return NextResponse.json({ received: true, result: connect ? "connect" : "platform" });
  } catch (e) {
    const row = await svc.from("webhook_events").select("id, attempts").eq("event_id", claimed.id).maybeSingle();
    if (row.data?.id) {
      const rules = ((await svc.from("commerce_rules").select("rule_key, value_int")
        .in("rule_key", ["webhook_backoff_base_seconds", "webhook_max_attempts"])).data ?? []) as
        { rule_key: string; value_int: number | null }[];
      const ruleInt = (k: string, fallback: number) => rules.find((r) => r.rule_key === k)?.value_int ?? fallback;
      const attempts = (typeof row.data.attempts === "number" ? row.data.attempts : 0) + 1;
      const baseSeconds = ruleInt("webhook_backoff_base_seconds", DEFAULT_BACKOFF_BASE_SECONDS);
      const maxAttempts = ruleInt("webhook_max_attempts", DEFAULT_MAX_ATTEMPTS);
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
