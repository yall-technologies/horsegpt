import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { toInvoice, type Invoice } from "@/lib/data/invoices";
import { isId } from "../domain/form";

export type Payment = { id: string; cents: number; day: string; how: string; note: string | null; byCard: boolean };
export type FullInvoice = Invoice & { payments: Payment[]; expenseIds: (string | null)[]; remindedAt: string | null };
type PayRow = { id: string; amount_cents: number | string; paid_on: string; paid_how: string; created_by: string | null };
type Base = Parameters<typeof toInvoice>[0];
type Row = Omit<Base, "invoice_lines" | "invoice_payments"> & {
  reminded_at: string | null; invoice_lines: (NonNullable<Base["invoice_lines"]>[number] & { expense_id: string | null; created_at: string })[] | null; invoice_payments: PayRow[] | null;
};

const soonest = <T extends { id: string }>(rows: T[] | null, when: (row: T) => string) =>
  [...(rows ?? [])].sort((a, b) => when(a).localeCompare(when(b)) || a.id.localeCompare(b.id));
/** Lines as they were written, payments by day. */
const inOrder = (row: Row): Row => ({ ...row, invoice_lines: soonest(row.invoice_lines, (l) => l.created_at), invoice_payments: soonest(row.invoice_payments, (p) => p.paid_on) });

/** One invoice with its lines and what came in on it. The notes on payments come only to the barn's money people. No rows: it isn't there or isn't the member's to see. */
export async function loadInvoice(id: string): Promise<Loaded<FullInvoice>> {
  if (!isId(id)) return { rows: [], state: "ok" };
  const { sb } = await db();
  const [r, notes] = await Promise.all([
    loadRows<Row>(sb.from("client_invoices").select("*,invoice_lines(*),invoice_payments(id,amount_cents,paid_on,paid_how,created_by)").eq("id", id)),
    loadRows<{ id: string; note: string }>(sb.rpc("invoice_pay_notes", { p_invoice: id })),
  ]);
  const noteOf = new Map(notes.rows.map((n) => [n.id, n.note]));
  return {
    state: r.state === "ok" ? notes.state : r.state,
    rows: r.rows.map(inOrder).map((row) => ({
      ...toInvoice(row),
      remindedAt: row.reminded_at,
      expenseIds: (row.invoice_lines ?? []).map((l) => l.expense_id),
      payments: (row.invoice_payments ?? []).map((p) => ({ id: p.id, cents: Number(p.amount_cents), day: p.paid_on, how: p.paid_how, note: noteOf.get(p.id) ?? null, byCard: p.paid_how === "card" && !p.created_by })),
    })),
  };
}
