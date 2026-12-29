import "server-only";
import type { FeedLine } from "@/lib/barn-shared";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

type Row = { plan_id: string; product: string; amount: number | null; unit: string | null; amount_to: number | null; mix_step: number | null; inventory_items: { photo_path: string | null } | null };
const PLANS = 200;
const keyOf = (plan: string, i: { product: string; amount: number | null; unit: string | null }) => [plan, i.product, i.amount === null ? "" : Number(i.amount), i.unit].join("|");

/** Adds the range, the mixing step and the product's photo to feed lines, and puts the steps in order. */
export async function withFeedMore<T extends { planId: string; items: FeedLine[] }>(rows: T[]): Promise<T[]> {
  const plans = [...new Set(rows.map((r) => r.planId))];
  const { sb } = await db();
  const parts = Array.from({ length: Math.ceil(plans.length / PLANS) }, (_, i) => plans.slice(i * PLANS, (i + 1) * PLANS));
  const got = await Promise.all(parts.map((ids) => loadRows<Row>(sb.from("feed_items").select("plan_id,product,amount,unit,amount_to,mix_step,inventory_items(photo_path)")
    .in("plan_id", ids).or("amount_to.not.is.null,mix_step.not.is.null,stock_item_id.not.is.null"))));
  const more = new Map(got.flatMap((g) => g.rows).map((r) => [keyOf(r.plan_id, r), r]));
  if (!more.size) return rows;
  const last = Number.MAX_SAFE_INTEGER;
  return rows.map((r) => ({
    ...r,
    items: r.items.map((i) => { const m = more.get(keyOf(r.planId, i)); return m ? { ...i, to: m.amount_to === null ? null : Number(m.amount_to), step: m.mix_step, photo: m.inventory_items?.photo_path ?? null } : i; })
      .sort((a, b) => (a.step ?? last) - (b.step ?? last)),
  }));
}
