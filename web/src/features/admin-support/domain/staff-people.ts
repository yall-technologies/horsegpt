// Plain words and money parsing for the staff list, refund requests and member notes.

const CENTS = 100;
export const MAX_REFUND_LIMIT_CENTS = 100_000_000;
export const NOTE_MIN = 2;
export const NOTE_MAX = 2000;

export const ROLE_WORD: Record<string, string> = { owner: "Owner", helper: "helper" };

export const dollars = (cents: number) => (cents / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** "$1,250.50" or "25" typed by a person, as cents. Null when it isn't an amount of money. */
export function parseDollars(typed: string): number | null {
  const t = typed.trim().replace(/^\$/, "").replace(/,(?=\d{3}(\D|$))/g, "");
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(t);
  return m ? Number(m[1]) * CENTS + Number((m[2] ?? "").padEnd(2, "0")) : null;
}

/** The refund box on the staff forms: empty means the usual helper limit. */
export function parseRefundLimit(typed: string): { cents: number | null } | { error: string } {
  if (!typed.trim()) return { cents: null };
  const cents = parseDollars(typed);
  if (cents == null) return { error: "Type the refund limit in dollars, like 25 or 25.50." };
  if (cents > MAX_REFUND_LIMIT_CENTS) return { error: `The most a refund limit can be is ${dollars(MAX_REFUND_LIMIT_CENTS)}.` };
  return { cents };
}

export function refundWords(role: string, limit: number | null, usual: number | null): string {
  if (role === "owner") return "Any amount";
  if (limit != null) return `Up to ${dollars(limit)}`;
  return usual == null ? "The usual helper limit" : `Up to ${dollars(usual)} (the usual helper limit)`;
}

export type RefundLine = { invoice_id: string | null; amount_cents: number; status: string; kind: string };
const COUNTED = ["requested", "pending", "succeeded"];

/** What is left to refund on one bill, and how much of that has been asked for but not finished. */
export function refundState(invoiceId: string, gross: number, refunds: readonly RefundLine[]) {
  const mine = refunds.filter((r) => r.invoice_id === invoiceId && r.kind === "refund" && COUNTED.includes(r.status));
  const sum = (list: readonly RefundLine[]) => list.reduce((n, r) => n + r.amount_cents, 0);
  return {
    left: Math.max(gross - sum(mine), 0),
    asked: sum(mine.filter((r) => r.status === "requested")),
    sent: sum(mine.filter((r) => r.status !== "requested")),
  };
}

/** The database's refund refusals, with its cents turned into dollars. Null for anything else. */
export function refundRefusal(message: string): string | null {
  const cents = (re: RegExp) => { const m = re.exec(message); return m ? Number(m[1]) : null; };
  if (message.includes("HG_NOT_REFUNDABLE")) return "Only a paid bill with a card payment on it can be refunded.";
  if (message.includes("HG_OVER_LIMIT")) {
    const limit = cents(/limit is (\d+) cents/);
    return limit == null ? "That is over your refund limit. Ask the Owner." : `Your refund limit is ${dollars(limit)}. Ask the Owner.`;
  }
  if (message.includes("HG_BAD_AMOUNT")) {
    const left = cents(/and (\d+) cents/);
    return left ? `Type an amount up to ${dollars(left)}.` : "There is nothing left to refund on this bill.";
  }
  return null;
}
