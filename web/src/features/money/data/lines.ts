import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { Line } from "../domain/line";

type Row = { ref_table: Line["table"]; ref_id: string; on_day: string; direction: "in" | "out"; category_id: string | null; category: string | null; kind: string; who: string | null; notes: string | null; cents: number | string; business_pct: number; paid_how: string | null; parts: { animal_id: string; cents: number }[]; receipt_path: string | null; locked: boolean; source_table: string | null; total: number | string };
export type LineFilter = { from: string; to: string; direction?: "in" | "out" | null; category?: string | null; horse?: string | null; find?: string | null; limit: number; skip?: number };

/** One page of the books, newest first, and how many lines match in all. */
export async function bookLines(book: Book, f: LineFilter): Promise<Loaded<Line> & { total: number }> {
  const { sb } = await db();
  const r = await loadRows<Row>(sb.rpc("money_lines", { p_owner: book.ownerId, p_barn: book.barnId, p_from: f.from, p_to: f.to, p_direction: f.direction ?? null, p_category: f.category ?? null, p_animal: f.horse ?? null, p_find: f.find || null, p_limit: f.limit, p_skip: f.skip ?? 0 }));
  return { state: r.state, total: Number(r.rows[0]?.total ?? 0), rows: r.rows.map((x) => ({ table: x.ref_table, id: x.ref_id, day: x.on_day, direction: x.direction, categoryId: x.category_id, category: x.category ?? "Other", kind: x.kind, who: x.who, notes: x.notes, cents: Number(x.cents), businessPct: x.business_pct, paidHow: x.paid_how, parts: x.parts.map((p) => ({ animalId: p.animal_id, cents: Number(p.cents) })), receiptPath: x.receipt_path, locked: x.locked, source: x.source_table })) };
}
