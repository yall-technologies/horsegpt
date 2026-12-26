import type { ReactNode } from "react";
import type { FeedPlan } from "@/lib/barn-shared";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { barnView } from "../data/barn";
import { optionsFor } from "../data/options";
import { FormButton } from "./form-button";

type More = { id: string; amount_to: number | null; mix_step: number | null; stock_item_id: string | null };

/** The button beside each feed that sets its range, its mixing step and the stock it comes from, and the units to pick from. */
export async function feedSlots(plans: readonly FeedPlan[]): Promise<{ slots: Record<string, ReactNode>; units: string[] }> {
  const { barn, can } = await barnView(Promise.resolve({}));
  if (!barn) return { slots: {}, units: [] };
  const { sb } = await db();
  const items = plans.flatMap((p) => p.items);
  const [options, more] = await Promise.all([optionsFor(barn.barn_id, ["feedUnits", "stock"]), items.length ? loadRows<More>(sb.from("feed_items").select("id,amount_to,mix_step,stock_item_id").in("plan_id", plans.map((p) => p.id))) : { rows: [] as More[] }]);
  const slots = can.edit ? Object.fromEntries(items.map((i) => [i.id, <FormButton key={i.id} form="feedMore" barn={barn.barn_id} options={options} values={more.rows.find((m) => m.id === i.id) ?? { id: i.id }} name={i.product} label="Range and mixing" variant="ghost" aria={`Range and mixing for ${i.product}`} />])) : {};
  return { slots, units: options.feedUnits.map((u) => u.label.toLowerCase()) };
}
