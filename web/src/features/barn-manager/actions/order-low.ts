"use server";
import { atReorder } from "@/lib/barn-shared";
import { barnScope } from "@/lib/data/barn-scope";
import { listInventory } from "@/lib/data/inventory";
import { shoppingList } from "@/lib/inventory-math";
import { barnView } from "../data/barn";
import { send } from "../data/call";
import { stockMore } from "../data/stock";
import { told, type Told } from "../data/words";

const CENTS = 100;

/** Starts an order with everything that is running low. */
export async function orderLow(): Promise<Told> {
  const { barn } = await barnView(Promise.resolve({}));
  if (!barn) return { ok: false, message: "Pick a barn first." };
  const [items, more] = await Promise.all([listInventory(await barnScope(barn.barn_id)), stockMore(barn.barn_id)]);
  const low = shoppingList(items.rows.map((i) => ({ id: i.id, name: i.name, unit: i.unit, onHand: i.onHand, perDay: i.perDay, reorderDays: i.reorderDays, packSize: i.pack, price: i.price, vendor: i.vendor })));
  const buy = [
    ...low.filter((l) => l.buy > 0).map((l) => ({ item_id: l.id, name: l.name, unit: l.unit, amount: l.buy, cost_cents: l.cost === null ? null : Math.round((l.cost * CENTS) / l.buy) })),
    ...more.filter((s) => atReorder(Number(s.on_hand), s.reorder_at) && !low.some((l) => l.id === s.id)).map((s) => ({ item_id: s.id, name: s.name, unit: s.unit, amount: Math.max(1, Number(s.reorder_at)), cost_cents: s.last_price_cents })),
  ];
  if (!buy.length) return { ok: true, message: "Nothing is running low." };
  const order = await send<{ id: string }>("stock_orders", (sb) => sb.from("stock_orders").insert({ barn_id: barn.barn_id }).select("id").single());
  if (!order.ok) return { ok: false, message: order.error };
  return told(await send("stock_order_lines", (sb) => sb.from("stock_order_lines").insert(buy.map((b) => ({ ...b, barn_id: barn.barn_id, order_id: order.data.id })))), `Started an order with ${buy.length} ${buy.length === 1 ? "thing" : "things"} running low.`);
}
