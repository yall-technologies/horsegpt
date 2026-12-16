import "server-only";
import type { supabaseService } from "@/lib/supabase/service";
import { ticketOrderFromSession, type TicketOrderInput, type TicketSession } from "@/lib/event-tickets";

// Card ticket sales: save the order (webhook and return page both call recordTicketOrder; the database keys on the
// Checkout session id, so repeats change nothing) and mark it refunded when Stripe refunds the charge.
type Svc = NonNullable<ReturnType<typeof supabaseService>>;
type Event = { type: string; data: { object: Record<string, unknown> } };

export async function recordTicketOrder(svc: Svc, o: TicketOrderInput): Promise<"recorded" | "duplicate"> {
  const { data, error } = await svc.rpc("record_ticket_order", {
    p_session: o.session, p_ticket: o.ticketId, p_event: o.eventId, p_buyer: o.buyerId, p_qty: o.qty, p_amount_cents: o.amountCents,
    p_currency: o.currency, p_payment_intent: o.paymentIntent, p_name: o.name, p_test: o.test,
  });
  if (error) throw new Error(`record_ticket_order: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as { inserted?: boolean } | null;
  return row?.inserted ? "recorded" : "duplicate";
}

/** Answers a short result when the event is a card ticket sale or its refund, or null when it isn't (the route goes on). */
export async function handleTicketEvent(svc: Svc, event: Event): Promise<string | null> {
  const obj = event.data.object;
  if (event.type === "checkout.session.completed") {
    const v = ticketOrderFromSession(obj as TicketSession);
    if (!v.ok) return v.reason === "not_ticket" ? null : `ticket_${v.reason}`;
    return `ticket_${await recordTicketOrder(svc, v.order)}`;
  }
  if (event.type === "charge.refunded") {
    const pi = typeof obj.payment_intent === "string" ? obj.payment_intent : null;
    if (!pi || obj.refunded !== true) return null;
    const { data, error } = await svc.rpc("refund_ticket_order", { p_payment_intent: pi });
    if (error) throw new Error(`refund_ticket_order: ${error.message}`);
    return Number(data) > 0 ? "ticket_refunded" : null;
  }
  return null;
}
