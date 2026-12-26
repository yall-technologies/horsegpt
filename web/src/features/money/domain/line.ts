/** One line in the books: an expense, money in, or a payment on an invoice. */
export type Line = {
  table: "expenses" | "barnledger_entries" | "invoice_payments"; id: string; day: string; direction: "in" | "out"; categoryId: string | null; category: string; kind: string;
  who: string | null; notes: string | null; cents: number; businessPct: number; paidHow: string | null; parts: { animalId: string; cents: number }[]; receiptPath: string | null; locked: boolean; source: string | null;
};
/** What a member can open to change: their own typed lines. A sale or an invoice payment is changed where it happened. */
export const canEdit = (l: Line) => !l.locked && (l.table === "expenses" || (l.table === "barnledger_entries" && l.source !== "tradingpost_orders"));
export const PAID_HOW = { cash: "Cash", check: "Check", card: "Card", transfer: "Bank transfer", wallet: "Cash wallet", other: "Other" } as const;
export type PaidHow = keyof typeof PAID_HOW;
export const PAID_HOW_KEYS = Object.keys(PAID_HOW) as PaidHow[];
