// Card ticket sales (Stripe TEST mode): the checks before a paid Checkout session becomes a ticket order, and the
// sums the producer sees. Pure, so unit tests can run it (tests/unit/event-tickets.test.mjs).

export type TicketSession = {
  id?: string; livemode?: boolean; payment_status?: string; amount_total?: number | null; currency?: string | null;
  metadata?: Record<string, string> | null; payment_intent?: string | { id?: string } | null;
};

export type TicketOrderInput = {
  session: string; ticketId: string; eventId: string; buyerId: string | null; qty: number; amountCents: number;
  currency: string; paymentIntent: string | null; name: string; test: boolean;
};

export type TicketVerdict = { ok: true; order: TicketOrderInput } | { ok: false; reason: "not_ticket" | "live_mode" | "not_paid" | "wrong_event" | "bad_data" };

export type TicketSale = { ticketId: string; eventId: string; name: string; priceCents: number; qty: number; buyerId: string };

/** The card page for a ticket. The braces stay literal: Stripe fills in the session id. */
export function ticketCheckoutParams(t: TicketSale, origin: string): Record<string, unknown> {
  return {
    mode: "payment",
    line_items: [{ quantity: t.qty, price_data: { currency: "usd", unit_amount: t.priceCents, product_data: { name: t.name } } }],
    metadata: { event_id: t.eventId, ticket_id: t.ticketId, kind: "event_ticket", buyer_id: t.buyerId, qty: String(t.qty), ticket_name: t.name.slice(0, 120) },
    client_reference_id: t.buyerId,
    success_url: `${origin}/event/${t.eventId}?tab=visit&paid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/event/${t.eventId}?tab=visit`,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isTicketSession = (s: TicketSession | null | undefined) => s?.metadata?.kind === "event_ticket";

/** Decide whether a Checkout session is a paid TEST card ticket sale; optionally that it belongs to this event. */
export function ticketOrderFromSession(s: TicketSession | null | undefined, expectEvent?: string): TicketVerdict {
  if (!s || !isTicketSession(s)) return { ok: false, reason: "not_ticket" };
  if (s.livemode || !/^cs_test_[A-Za-z0-9]+$/.test(s.id ?? "")) return { ok: false, reason: "live_mode" };
  if (s.payment_status !== "paid") return { ok: false, reason: "not_paid" };
  const m = s.metadata ?? {};
  if (!UUID.test(m.ticket_id ?? "") || !UUID.test(m.event_id ?? "")) return { ok: false, reason: "bad_data" };
  if (expectEvent && m.event_id !== expectEvent) return { ok: false, reason: "wrong_event" };
  const qty = Number(m.qty);
  const amount = typeof s.amount_total === "number" ? s.amount_total : NaN;
  if (!Number.isInteger(qty) || qty < 1 || qty > 10 || !Number.isInteger(amount) || amount < 0) return { ok: false, reason: "bad_data" };
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null;
  return {
    ok: true,
    order: {
      session: s.id!, ticketId: (m.ticket_id ?? ""), eventId: (m.event_id ?? ""), buyerId: UUID.test(m.buyer_id ?? "") ? m.buyer_id ?? null : null,
      qty, amountCents: amount, currency: (s.currency || "usd").toLowerCase(), paymentIntent: pi, name: (m.ticket_name ?? "").slice(0, 120), test: true,
    },
  };
}

export type SaleRow = { qty: number; amount_cents: number; status: string };

/** Tickets sold and money taken, counting only sales that weren't refunded. */
export function salesTotals(rows: SaleRow[]): { orders: number; tickets: number; cents: number; refunded: number } {
  let orders = 0, tickets = 0, cents = 0, refunded = 0;
  for (const r of rows) {
    if (r.status === "refunded") { refunded += 1; continue; }
    orders += 1; tickets += r.qty; cents += r.amount_cents;
  }
  return { orders, tickets, cents, refunded };
}
