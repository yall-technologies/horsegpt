import { csvCell } from "./csv-cell.ts";

const CENTS = 100;
const MONEY_PLACES = 2;
const HEAD = ["Date and time (UTC)", "Record", "Detail", "Member number", "Debit", "Credit", "Amount", "Currency", "Status", "Payment reference", "Record ID"];

export type MoneyLine = {
  moved_at: string; record_id: string; record: string; detail: string | null; member_no: number | null; debit_cents: number | null; credit_cents: number | null;
  amount_cents: number | null; currency: string; status: string | null; reference: string | null;
};

const dollars = (cents: number | null) => (cents === null ? "" : (cents / CENTS).toFixed(MONEY_PLACES));

/** A year's money records as a CSV for the accountant. A minus amount is money going back; it stays a number. */
export function moneyFile(lines: MoneyLine[]): string {
  const rows = lines.map((l) => [
    csvCell(l.moved_at), csvCell(l.record), csvCell(l.detail), csvCell(l.member_no), dollars(l.debit_cents), dollars(l.credit_cents), dollars(l.amount_cents),
    csvCell(l.currency.toUpperCase()), csvCell(l.status), csvCell(l.reference), csvCell(l.record_id),
  ]);
  return [HEAD, ...rows].map((r) => r.join(",")).join("\r\n");
}
