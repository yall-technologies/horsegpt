// Words, sums and form reading for the invoice screens.
import type { Invoice } from "@/lib/data/invoices";
import { balanceCents, isOpen, shownStatus } from "@/lib/invoices";
import { INVOICE } from "../config/invoice-limits";
import { CENTS } from "../config/money-limits";

export const SHOWS = [{ key: "open", label: "Open" }, { key: "paid", label: "Paid" }, { key: "drafts", label: "Drafts" }, { key: "estimates", label: "Estimates" }] as const;
export type Show = (typeof SHOWS)[number]["key"];
export const showFrom = (v: string | string[] | undefined): Show => SHOWS.find((s) => s.key === v)?.key ?? "open";

const inShow: Record<Show, (i: Invoice) => boolean> = {
  open: (i) => i.kind === "invoice" && isOpen(i.status),
  paid: (i) => i.kind === "invoice" && i.status === "paid",
  drafts: (i) => i.status === "draft",
  estimates: (i) => i.kind === "estimate" && i.status !== "draft" && i.status !== "void",
};
const LAST = "9999-12-31";
/** One filter's invoices. Open ones: the longest overdue first, then the next due. Others: newest first, as they came. */
export function invoicesFor(rows: Invoice[], show: Show): Invoice[] {
  const list = rows.filter(inShow[show]);
  return show === "open" ? list.sort((a, b) => (a.dueOn ?? LAST).localeCompare(b.dueOn ?? LAST)) : list;
}
export const owedCents = (rows: Invoice[]) => rows.filter(inShow.open).reduce((n, i) => n + balanceCents(i), 0);

export type Mark = { label: string; tone: "neutral" | "teal" | "ok" | "danger" };
/** What an invoice or estimate shows as. */
export function markFor(i: Pick<Invoice, "kind" | "status" | "answer" | "dueOn">, today: string): Mark {
  if (i.status === "void") return { label: "Cancelled", tone: "neutral" };
  if (i.status === "draft") return { label: "Draft", tone: "neutral" };
  if (i.kind === "estimate") {
    if (i.answer === "yes") return { label: "Said yes", tone: "ok" };
    if (i.answer === "no") return { label: "Said no", tone: "neutral" };
    return { label: "Waiting for an answer", tone: "teal" };
  }
  const s = shownStatus(i.status, i.dueOn, today);
  if (s === "paid") return { label: "Paid", tone: "ok" };
  return s === "overdue" ? { label: "Overdue", tone: "danger" } : { label: "Sent", tone: "teal" };
}

export const lineCents = (qty: number, unitCents: number) => Math.round(qty * unitCents);
/** "2" or "1.5" -> a count above 0. null otherwise. */
export function qtyFrom(typed: string): number | null {
  const t = typed.trim();
  return /^\d{1,5}(\.\d{1,2})?$/.test(t) && Number(t) > 0 ? Number(t) : null;
}
/** "1,200.50" or "-25" (money off) -> cents. null when it isn't an amount. */
export function priceFrom(typed: string): number | null {
  const t = typed.replace(/[\s$,]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(Number(t) * CENTS);
  return Math.abs(c) <= INVOICE.unitCents ? c : null;
}
