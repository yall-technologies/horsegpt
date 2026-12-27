import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { Repeats } from "../domain/money-plan";

export type Bill = {
  id: string; payee: string; categoryId: string | null; amountCents: number; dueOn: string; repeats: Repeats; dueDay: number; repeatUntil: string | null;
  remindDays: number; autopay: boolean; notes: string | null; status: "open" | "paid" | "skipped"; paidOn: string | null; horses: string[];
};
type Row = {
  id: string; payee: string; category_id: string | null; amount_cents: number | string; due_on: string; repeats: Repeats; due_day: number; repeat_until: string | null;
  remind_days: number; autopay: boolean; notes: string | null; status: Bill["status"]; paid_on: string | null; money_bill_horses: { animal_id: string }[] | null;
};
const COLS = "id,payee,category_id,amount_cents,due_on,repeats,due_day,repeat_until,remind_days,autopay,notes,status,paid_on,money_bill_horses(animal_id)";

/** One set of books' bills to pay: the open ones (soonest first) or the finished ones (latest first). */
export async function listBills(book: Book, which: "open" | "done", limit: number): Promise<Loaded<Bill>> {
  const { sb } = await db();
  const q = sb.from("money_bills").select(COLS);
  const mine = book.barnId ? q.eq("barn_id", book.barnId) : q.eq("created_by", book.ownerId).is("barn_id", null);
  const r = await loadRows<Row>(which === "open"
    ? mine.eq("status", "open").order("due_on").order("payee").limit(limit)
    : mine.neq("status", "open").order("updated_at", { ascending: false }).limit(limit));
  return { state: r.state, rows: r.rows.map((b) => ({ id: b.id, payee: b.payee, categoryId: b.category_id, amountCents: Number(b.amount_cents), dueOn: b.due_on, repeats: b.repeats, dueDay: b.due_day, repeatUntil: b.repeat_until, remindDays: b.remind_days, autopay: b.autopay, notes: b.notes, status: b.status, paidOn: b.paid_on, horses: (b.money_bill_horses ?? []).map((h) => h.animal_id) })) };
}
