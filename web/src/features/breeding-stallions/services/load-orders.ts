import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type OrderState = "asked" | "accepted" | "shipped" | "arrived" | "declined" | "cancelled";
export type SemenOrder = {
  id: string; breeding_id: string; side: "mare" | "stallion"; stallion_animal_id: string; stallion_name: string | null; mare_name: string | null; kind: "fresh_cooled" | "frozen"; doses: number; needed_on: string;
  ship_name: string; ship_address: string; ship_phone: string | null; note: string | null; state: OrderState; answer: string | null; courier: string | null; tracking: string | null; shipped_on: string | null; arrived_on: string | null;
  container_due_on: string | null; container_back_on: string | null; asker: string | null; created_at: string; stock: number | null;
};
/** Every semen order I sit on either side of: open ones first. */
export async function loadOrders(): Promise<Loaded<SemenOrder>> {
  const sb = await supabaseServer();
  return loadRows<SemenOrder>(sb.rpc("my_semen_orders"));
}
/** Frozen doses on hand. Null when no collection was logged, or it isn't my stallion. */
export async function frozenStock(stallionId: string): Promise<number | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("semen_stock", { p_stallion: stallionId });
  return typeof data === "number" ? data : null;
}
