import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

export type FoundCost = { table: string; id: string; day: string; who: string | null; what: string; cents: number; categoryKey: string };
type Row = { source_table: string; source_id: string; on_day: string; who: string | null; what: string; cents: number | string; category_key: string };

/** Costs paid elsewhere in the app that aren't in the member's own books yet. */
export async function foundCosts(): Promise<Loaded<FoundCost>> {
  const { sb } = await db();
  const r = await loadRows<Row>(sb.rpc("money_found"));
  return { state: r.state, rows: r.rows.map((x) => ({ table: x.source_table, id: x.source_id, day: x.on_day, who: x.who, what: x.what, cents: Number(x.cents), categoryKey: x.category_key })) };
}
