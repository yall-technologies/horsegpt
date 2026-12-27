import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Category } from "../domain/categories";

type Row = { id: string; category_key: string; label: string; kind: "income" | "expense"; base_kind: string; tax_line: string | null; owner_id: string | null; active: boolean };

/** Shared categories and the ones of the books the member can open, in their order. */
export const listCategories = cache(async (): Promise<Category[]> => {
  const { sb } = await db();
  const r = await loadRows<Row>(sb.from("barnledger_categories").select("id,category_key,label,kind,base_kind,tax_line,owner_id,active").order("kind").order("sort").order("label"));
  return r.rows.map((c) => ({ id: c.id, key: c.category_key, label: c.label, kind: c.kind, baseKind: c.base_kind, taxLine: c.tax_line, mine: c.owner_id !== null, active: c.active }));
});
