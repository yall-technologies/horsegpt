import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { Budget } from "../domain/budget-alerts";

export type DueBill = { id: string; payee: string; cents: number; dueOn: string };

/** Open bills of these books due on or before a day, the soonest first. */
export async function billsDue(book: Book, until: string, limit: number): Promise<Loaded<DueBill>> {
  const { sb } = await db();
  const q = sb.from("money_bills").select("id,payee,amount_cents,due_on").eq("status", "open").lte("due_on", until).order("due_on").limit(limit);
  const r = await loadRows<{ id: string; payee: string; amount_cents: number | string; due_on: string }>(book.barnId ? q.eq("barn_id", book.barnId) : q.is("barn_id", null).eq("created_by", book.ownerId));
  return { state: r.state, rows: r.rows.map((b) => ({ id: b.id, payee: b.payee, cents: Number(b.amount_cents), dueOn: b.due_on })) };
}

export async function bookBudgets(book: Book): Promise<Loaded<Budget>> {
  const { sb } = await db();
  const q = sb.from("money_budgets").select("id,animal_id,category_id,period,amount_cents");
  const r = await loadRows<{ id: string; animal_id: string | null; category_id: string | null; period: "month" | "year"; amount_cents: number | string }>(
    book.barnId ? q.eq("barn_id", book.barnId) : q.is("barn_id", null).eq("created_by", book.ownerId));
  return { state: r.state, rows: r.rows.map((b) => ({ id: b.id, animalId: b.animal_id, categoryId: b.category_id, period: b.period, cents: Number(b.amount_cents) })) };
}
