import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";

export type Budget = { id: string; animalId: string | null; categoryId: string | null; period: "month" | "year"; amountCents: number };
type Row = { id: string; animal_id: string | null; category_id: string | null; period: Budget["period"]; amount_cents: number | string };

export async function listBudgets(book: Book): Promise<Loaded<Budget>> {
  const { sb } = await db();
  const q = sb.from("money_budgets").select("id,animal_id,category_id,period,amount_cents");
  const r = await loadRows<Row>((book.barnId ? q.eq("barn_id", book.barnId) : q.eq("created_by", book.ownerId).is("barn_id", null)).order("period").order("created_at"));
  return { state: r.state, rows: r.rows.map((b) => ({ id: b.id, animalId: b.animal_id, categoryId: b.category_id, period: b.period, amountCents: Number(b.amount_cents) })) };
}
