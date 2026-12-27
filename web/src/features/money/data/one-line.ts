import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { Category } from "../domain/categories";
import { BUSINESS_PCT } from "../config/books-limits";

export type OneLine = {
  id: string; day: string; cents: number; categoryId: string; who: string; notes: string; businessPct: number; paidHow: string;
  parts: { animalId: string; cents: number }[]; receiptPath: string | null; fromCare: boolean; fromMarket: boolean; source: string | null;
};
type Spent = { id: string; spent_on: string; kind: string; amount_cents: number | string; vendor: string | null; notes: string | null; category_id: string | null; business_pct: number; paid_how: string | null; animal_id: string | null; receipt_path: string | null; care_record_id: string | null; source_table: string | null; expense_splits: { animal_id: string; amount_cents: number | string }[] };
type Got = { id: string; occurred_on: string; category_key: string; amount_cents: number | string; payer: string | null; memo: string | null; paid_how: string | null; horse_uuid: string | null; source_table: string | null; source_order_id: string | null };

/** One line of these books, or null when it isn't there. A line without a category shows the shared one the totals count it under. */
export async function oneLine(book: Book, table: "expenses" | "barnledger_entries", id: string, categories: Category[]): Promise<OneLine | null | "error"> {
  const { sb } = await db();
  if (table === "expenses") {
    const q = sb.from("expenses").select("id,spent_on,kind,amount_cents,vendor,notes,category_id,business_pct,paid_how,animal_id,receipt_path,care_record_id,source_table,expense_splits(animal_id,amount_cents)").eq("id", id);
    const r = await loadRows<Spent>((book.barnId ? q.eq("barn_id", book.barnId) : q.is("barn_id", null).eq("created_by", book.ownerId)).maybeSingle());
    const e = r.rows[0];
    if (!e) return r.state === "error" ? "error" : null;
    const key = e.vendor === "Mileage" && e.kind === "hauling" ? "mileage" : e.kind === "board" ? "board_paid" : e.kind;
    const parts = e.expense_splits.length ? e.expense_splits.map((s) => ({ animalId: s.animal_id, cents: Number(s.amount_cents) })) : e.animal_id ? [{ animalId: e.animal_id, cents: Number(e.amount_cents) }] : [];
    return { id: e.id, day: e.spent_on, cents: Number(e.amount_cents), categoryId: e.category_id ?? categories.find((c) => !c.mine && c.key === key)?.id ?? "", who: e.vendor ?? "", notes: e.notes ?? "", businessPct: e.business_pct, paidHow: e.paid_how ?? "", parts, receiptPath: e.receipt_path, fromCare: Boolean(e.care_record_id), fromMarket: false, source: e.source_table };
  }
  const q = sb.from("barnledger_entries").select("id,occurred_on,category_key,amount_cents,payer,memo,paid_how,horse_uuid,source_table,source_order_id").eq("id", id);
  const r = await loadRows<Got>((book.barnId ? q.eq("barn_uuid", book.barnId) : q.is("barn_uuid", null).eq("owner_id", book.ownerId)).maybeSingle());
  const b = r.rows[0];
  if (!b) return r.state === "error" ? "error" : null;
  return { id: b.id, day: b.occurred_on, cents: Number(b.amount_cents), categoryId: categories.find((c) => c.kind === "income" && c.key === b.category_key)?.id ?? "", who: b.payer ?? "", notes: b.memo ?? "", businessPct: BUSINESS_PCT, paidHow: b.paid_how ?? "", parts: b.horse_uuid ? [{ animalId: b.horse_uuid, cents: Number(b.amount_cents) }] : [], receiptPath: null, fromCare: false, fromMarket: Boolean(b.source_order_id) || b.source_table === "tradingpost_orders", source: b.source_table };
}
