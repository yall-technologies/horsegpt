import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { TotalRow } from "../domain/report";

type Row = { month: string; direction: "in" | "out"; category_id: string | null; category_key: string | null; category: string | null; tax_line: string | null; animal_id: string | null; cents: number | string; business_cents: number | string; n: number | string };

/** Money in and out of one set of books between two days, added up by month, category and horse. */
export async function bookTotals(book: Book, from: string, to: string): Promise<Loaded<TotalRow>> {
  const { sb } = await db();
  const r = await loadRows<Row>(sb.rpc("money_totals", { p_owner: book.ownerId, p_barn: book.barnId, p_from: from, p_to: to }));
  return { state: r.state, rows: r.rows.map((x) => ({ month: x.month, direction: x.direction, categoryId: x.category_id, categoryKey: x.category_key, category: x.category ?? "Other", taxLine: x.tax_line, animalId: x.animal_id, cents: Number(x.cents), businessCents: Number(x.business_cents), count: Number(x.n) })) };
}
