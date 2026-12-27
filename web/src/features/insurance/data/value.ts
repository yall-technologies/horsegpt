import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { SalesLike } from "../domain/value";

type Row = { sales: number; low_cents: number | null; middle_cents: number | null; high_cents: number | null; own_cents: number | null; own_on: string | null; own_sale: string | null };

/** What horses of the same breed and sex brought. Null when it couldn't be read. */
export async function salesLike(horseId: string, years: number): Promise<SalesLike | null> {
  const { sb } = await db();
  const r = (await loadRows<Row>(sb.rpc("cover_sales_like", { p_animal: horseId, p_years: years }))).rows[0];
  return r ? { sales: r.sales, lowCents: r.low_cents, middleCents: r.middle_cents, highCents: r.high_cents, ownCents: r.own_cents, ownOn: r.own_on, ownSale: r.own_sale } : null;
}
