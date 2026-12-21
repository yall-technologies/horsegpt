// CounterTop offline-first booth tickets. IndexedDB holds quotes until quote-to-pay syncs.
export const POS_DB = "horsegpt-countertop";
export const POS_STORE = "tickets";
export const POS_DB_VERSION = 1;

export type PosTicket = { offlineKey: string; quoteCents: number; status: "quoted" | "paid" };

export function quoteToPayReady(ticket: PosTicket): boolean {
  return ticket.status === "quoted" && ticket.quoteCents > 0;
}
