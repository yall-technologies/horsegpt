import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";

export const REPEATS = { weekly: "Every week", biweekly: "Every two weeks", monthly: "Every month", quarterly: "Every three months", twice_a_year: "Twice a year", yearly: "Every year" } as const;
export type RepeatingBill = { id: string; payee: string; cents: number; repeats: keyof typeof REPEATS; dueOn: string };
type Row = { id: string; payee: string; amount_cents: number | string; repeats: keyof typeof REPEATS; due_on: string };

/** The bills of one set of books that come round again. */
export async function repeatingBills(book: Book): Promise<Loaded<RepeatingBill>> {
  const { sb } = await db();
  const q = sb.from("money_bills").select("id,payee,amount_cents,repeats,due_on").eq("status", "open").neq("repeats", "none");
  const r = await loadRows<Row>((book.barnId ? q.eq("barn_id", book.barnId) : q.is("barn_id", null).eq("created_by", book.ownerId)).order("due_on"));
  return { state: r.state, rows: r.rows.map((b) => ({ id: b.id, payee: b.payee, cents: Number(b.amount_cents), repeats: b.repeats, dueOn: b.due_on })) };
}
