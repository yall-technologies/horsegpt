import "server-only";
import type { supabaseService } from "@/lib/supabase/service";
import type { TicketOrderInput } from "@/lib/event-tickets";

// Saves a card ticket sale. The webhook and the return page both call this; the database keys on the Checkout
// session id, so repeats change nothing.
type Svc = NonNullable<ReturnType<typeof supabaseService>>;

export async function recordTicketOrder(svc: Svc, o: TicketOrderInput): Promise<"recorded" | "duplicate"> {
  const { data, error } = await svc.rpc("record_ticket_order", {
    p_session: o.session, p_ticket: o.ticketId, p_event: o.eventId, p_buyer: o.buyerId, p_qty: o.qty, p_amount_cents: o.amountCents,
    p_currency: o.currency, p_payment_intent: o.paymentIntent, p_name: o.name, p_test: o.test,
  });
  if (error) throw new Error(`record_ticket_order: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as { inserted?: boolean } | null;
  return row?.inserted ? "recorded" : "duplicate";
}
