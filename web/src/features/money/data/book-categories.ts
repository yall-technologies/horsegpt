import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { Category } from "../domain/categories";

type Row = { id: string; category_key: string; label: string; kind: "income" | "expense"; base_kind: string; tax_line: string | null; owner_id: string | null; barn_id: string | null; active: boolean };

/** The shared categories and the own ones of this one set of books. */
export async function bookCategories(book: Book): Promise<Loaded<Category>> {
  const { sb } = await db();
  const r = await loadRows<Row>(sb.from("barnledger_categories").select("id,category_key,label,kind,base_kind,tax_line,owner_id,barn_id,active").order("sort").order("label"));
  const ofBook = (c: Row) => c.owner_id === null || (book.barnId ? c.barn_id === book.barnId : c.barn_id === null && c.owner_id === book.ownerId);
  return { state: r.state, rows: r.rows.filter(ofBook).map((c) => ({ id: c.id, key: c.category_key, label: c.label, kind: c.kind, baseKind: c.base_kind, taxLine: c.tax_line, mine: c.owner_id !== null, active: c.active })) };
}
