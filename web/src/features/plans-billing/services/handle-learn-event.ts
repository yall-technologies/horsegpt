import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { stripe } from "./stripe-request";
import { saveDispute } from "./save-dispute";
import { applyLearnSession } from "./apply-learn-session";
import {
  invoiceSubscriptionId, invoiceSubscriptionMeta, learnRoute, periodEndIso, refundRows, type LearnSession,
} from "../domain/learn-pay";

// Stripe webhook, Learn part. handleLearnEvent answers a short result when the event belongs to paid Learn content (the route then stops:
// it must never reach stripe_apply_event, which would change the member's AI plan), or null when it is not Learn's.
// Everything here is safe to repeat (the database dedupes on session, invoice and refund ids). A failure throws: the route answers 500
// and Stripe retries. Test mode only: the Stripe client refuses live objects.
type Svc = NonNullable<ReturnType<typeof supabaseService>>;
type Obj = Record<string, unknown>;
type Event = { id: string; type: string; livemode: boolean; created: number; data: { object: Obj } };
type Sub = { id: string; status?: string; metadata?: Record<string, string>; current_period_end?: number | null; items?: { data?: { current_period_end?: number | null }[] } };

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : v && typeof v === "object" && typeof (v as { id?: unknown }).id === "string" ? (v as { id: string }).id : null);

export async function handleLearnEvent(svc: Svc, event: Event): Promise<string | null> {
  const obj = event.data.object;
  switch (learnRoute(event.type, obj)) {
    case "session": {
      const session = obj as LearnSession;
      const r = await applyLearnSession(svc, session, null);
      return `learn_${r.result}`;
    }
    case "subscription": {
      const sub = obj as unknown as Sub;
      const { data, error } = await svc.rpc("svc_learn_membership_status", {
        p_subscription: sub.id, p_status: event.type.endsWith(".deleted") ? "canceled" : sub.status ?? "", p_period_end: periodEndIso(sub),
      });
      if (error) throw new Error(`membership status: ${error.message}`);
      return `learn_${String(data)}`;
    }
    case "invoice": return invoiceEvent(svc, event);
    case "charge": return refundEvent(svc, event);
    case "dispute": return disputeEvent(svc, event);
    default: return null;
  }
}

async function invoiceEvent(svc: Svc, event: Event): Promise<string | null> {
  const inv = event.data.object;
  const subId = invoiceSubscriptionId(inv);
  let meta = invoiceSubscriptionMeta(inv);
  let sub: Sub | null = null;
  if (subId && meta?.kind !== "learn_membership") {
    sub = await stripe<Sub>("GET", `/subscriptions/${subId}`);
    meta = sub.metadata ?? meta;
  }
  if (meta?.kind !== "learn_membership") return null;
  if (event.type !== "invoice.paid" && event.type !== "invoice.payment_succeeded") return "learn_ignored";
  const amount = Number(inv.amount_paid ?? 0);
  if (!subId || !str(inv.id) || !/^[0-9a-f-]{36}$/i.test(meta.membership_id ?? "") || amount < 1) return "learn_ignored";
  sub = sub ?? await stripe<Sub>("GET", `/subscriptions/${subId}`);
  const { data, error } = await svc.rpc("svc_learn_membership_paid", {
    p_membership: meta.membership_id, p_invoice: inv.id, p_amount: amount, p_currency: String(inv.currency ?? ""), p_subscription: subId,
    p_period_end: periodEndIso(sub), p_session: null, p_livemode: Boolean(event.livemode),
  });
  if (error) throw new Error(`membership invoice: ${error.message}`);
  return `learn_${String(data)}`;
}

// Is this payment Learn money? Returns the sale reference (checkout session id for a purchase, invoice id for a membership), or null.
async function saleOf(chargeId: string | null, paymentIntent: string | null): Promise<{ intent: string | null; saleRef: string | null } | null> {
  let pi = paymentIntent;
  if (!pi && chargeId) pi = str((await stripe<Obj>("GET", `/charges/${chargeId}`)).payment_intent);
  if (!pi) return null;
  const intent = await stripe<Obj>("GET", `/payment_intents/${pi}`);
  const meta = intent.metadata as Record<string, string> | undefined;
  if (meta?.kind === "learn_purchase") {
    const sessions = await stripe<{ data: { id: string }[] }>("GET", "/checkout/sessions", { payment_intent: pi, limit: 1 });
    return { intent: pi, saleRef: sessions.data[0]?.id ?? null };
  }
  let invoiceId = str(intent.invoice);
  if (!invoiceId) {
    try {
      const pays = await stripe<{ data: { invoice?: string }[] }>("GET", "/invoice_payments", { payment: { type: "payment_intent", payment_intent: pi }, limit: 1 });
      invoiceId = pays.data[0]?.invoice ?? null;
    } catch { /* an older API has no such list: the invoice id came on the payment intent */ }
  }
  if (!invoiceId) return null;
  const inv = await stripe<Obj>("GET", `/invoices/${invoiceId}`);
  let meta2 = invoiceSubscriptionMeta(inv);
  const subId = invoiceSubscriptionId(inv);
  if (meta2?.kind !== "learn_membership" && subId) meta2 = (await stripe<Sub>("GET", `/subscriptions/${subId}`)).metadata ?? null;
  return meta2?.kind === "learn_membership" ? { intent: pi, saleRef: invoiceId } : null;
}

async function refundEvent(svc: Svc, event: Event): Promise<string | null> {
  const obj = event.data.object;
  const isRefund = event.type.startsWith("refund.") || event.type === "charge.refund.updated";
  const chargeId = isRefund ? str(obj.charge) : str(obj.id);
  const sale = await saleOf(chargeId, str(obj.payment_intent));
  if (!sale) return null;
  const listed = chargeId ? await stripe<{ data: { id?: string; amount?: number; status?: string }[] }>("GET", "/refunds", { charge: chargeId, limit: 100 }) : { data: [] };
  const rows = refundRows([...listed.data, ...(isRefund ? [obj as { id?: string; amount?: number; status?: string }] : [])]);
  const seen = new Set<string>();
  const results: string[] = [];
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const { data, error } = await svc.rpc("svc_learn_refund", { p_kind: "refund", p_ref: r.id, p_payment_intent: sale.intent, p_sale_ref: sale.saleRef, p_amount: r.amount });
    if (error) throw new Error(`learn refund: ${error.message}`);
    results.push(String(data));
  }
  return `learn_refund:${results.join(",") || "none"}`;
}

async function disputeEvent(svc: Svc, event: Event): Promise<string | null> {
  const obj = event.data.object;
  const sale = await saleOf(str(obj.charge), str(obj.payment_intent));
  if (!sale) return null;
  await saveDispute(svc, obj, sale.saleRef);
  if (event.type !== "charge.dispute.created") return "learn_ignored";
  const { data, error } = await svc.rpc("svc_learn_refund", { p_kind: "chargeback", p_ref: String(obj.id), p_payment_intent: sale.intent, p_sale_ref: sale.saleRef, p_amount: Number(obj.amount ?? 0) });
  if (error) throw new Error(`learn chargeback: ${error.message}`);
  return `learn_chargeback:${String(data)}`;
}
