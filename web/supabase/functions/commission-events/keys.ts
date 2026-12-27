// Pure rules of the commission sender. No network, no Deno APIs, so the node tests can run them.

type Message = { kind?: unknown; payload?: unknown };

const SALES = new Set(["sale_paid", "subscription_renewed", "marketplace_order_settled"]);
const MONEY_BACK = new Set(["refund", "chargeback"]);
const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/**
 * The name of the payment a message is about, such as "sale:in_123". Two messages with the same name are about the same
 * money, whichever line they came from, so the receiver counts a name once. Null when the message isn't about money.
 */
export function paymentKey(ev: Message): string | null {
  const kind = String(ev.kind);
  const about = SALES.has(kind) ? "sale" : MONEY_BACK.has(kind) ? kind : null;
  const data = (ev.payload ?? {}) as Record<string, unknown>;
  // Learn's books write "sale:cs_123" where the others write "cs_123".
  const ref = (text(data.order_id) ?? text(data.stripe_id))?.split(":").at(-1);
  return about && ref ? `${about}:${ref}` : null;
}

const TIMED_OUT = 408, TOO_MANY = 429, SERVER_FAULT = 500;

/** True when the receiver was away or busy, so the same message is worth sending again. A plain refusal is not. */
export const worthSendingAgain = (status: number): boolean =>
  status === TIMED_OUT || status === TOO_MANY || status >= SERVER_FAULT;
