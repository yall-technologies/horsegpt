import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "@features/money";
import type { Every, Loan } from "../domain/loan";

type Row = { id: string; created_by: string; barn_id: string | null; asset_id: string | null; application_id: string | null; name: string; lender: string | null; owed_cents: number; rate_pct: number | string; every: Every; notes: string | null };
type PayRow = { id: string; loan_id: string; n: number; due_on: string; interest_cents: number; principal_cents: number; left_cents: number; paid_on: string | null };
const PAGE = 1000;

/** Every payment of these loans. A long loan has more than one page of them. */
async function paymentsOf(ids: string[]): Promise<Loaded<PayRow>> {
  const { sb } = await db();
  const rows: PayRow[] = [];
  for (;;) {
    const r = await loadRows<PayRow>(sb.from("fund_loan_payments").select("id,loan_id,n,due_on,interest_cents,principal_cents,left_cents,paid_on").in("loan_id", ids).order("loan_id").order("n").range(rows.length, rows.length + PAGE - 1));
    if (r.state !== "ok") return { state: r.state, rows: [] };
    rows.push(...r.rows);
    if (r.rows.length < PAGE) return { state: "ok", rows };
  }
}
/** The open book's loans, or the one asked for, each with its payments in order. */
export async function loansOf(book: Book, only?: string): Promise<Loaded<Loan>> {
  const { sb } = await db();
  let all = sb.from("fund_loans").select("id,created_by,barn_id,asset_id,application_id,name,lender,owed_cents,rate_pct,every,notes").order("name");
  if (only) all = all.eq("id", only);
  const r = await loadRows<Row>(book.barnId ? all.eq("barn_id", book.barnId) : all.is("barn_id", null).eq("created_by", book.ownerId));
  if (r.state !== "ok" || !r.rows.length) return { state: r.state, rows: [] };
  const pays = await paymentsOf(r.rows.map((l) => l.id));
  return {
    state: pays.state,
    rows: r.rows.map((l) => ({
      id: l.id, barnId: l.barn_id, ownerId: l.created_by, assetId: l.asset_id, applicationId: l.application_id, name: l.name, lender: l.lender, owedCents: l.owed_cents, ratePct: Number(l.rate_pct), every: l.every, notes: l.notes,
      payments: pays.rows.filter((p) => p.loan_id === l.id).map((p) => ({ id: p.id, n: p.n, dueOn: p.due_on, interestCents: p.interest_cents, principalCents: p.principal_cents, leftCents: p.left_cents, paidOn: p.paid_on })),
    })),
  };
}
