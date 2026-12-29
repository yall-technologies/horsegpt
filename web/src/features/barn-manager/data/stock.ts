import "server-only";
import { cache } from "react";
import { barnRows } from "./rows";

export type StockMore = {
  id: string; name: string; unit: string | null; on_hand: number; site_id: string | null; reorder_at: number | null; last_bought_on: string | null; last_bought_from: string | null; last_price_cents: number | null;
  sell_cents: number | null; business: string | null; photo_path: string | null; scoop_ounces: number | null;
};
export type Move = { id: string; item_id: string; change: number; left_after: number; why: string; note: string | null; created_by: string | null; created_at: string };
export type Order = { id: string; state: "list" | "ordered" | "received"; supplier: string | null; note: string | null; ordered_on: string | null; received_on: string | null; created_at: string };
export type OrderLine = { id: string; order_id: string; item_id: string | null; name: string; amount: number; unit: string | null; cost_cents: number | null; got: number | null };
const MORE = "id,name,unit,on_hand,site_id,reorder_at,last_bought_on,last_bought_from,last_price_cents,sell_cents,business,photo_path,scoop_ounces";

export const stockMore = cache(async (barn: string) => (await barnRows<StockMore>("inventory_items", MORE, barn, { order: "name" })).rows);
export const stockMoves = cache(async (barn: string, from?: string) => (await barnRows<Move>("stock_moves", "id,item_id,change,left_after,why,note,created_by,created_at", barn, { newest: true, ...(from ? { from: { created_at: from } } : {}) })).rows);
export const stockOrders = cache(async (barn: string) => {
  const [orders, lines] = await Promise.all([barnRows<Order>("stock_orders", "id,state,supplier,note,ordered_on,received_on,created_at", barn, { newest: true }), barnRows<OrderLine>("stock_order_lines", "id,order_id,item_id,name,amount,unit,cost_cents,got", barn)]);
  return { state: orders.state, rows: orders.rows.map((o) => ({ ...o, lines: lines.rows.filter((l) => l.order_id === o.id) })) };
});
