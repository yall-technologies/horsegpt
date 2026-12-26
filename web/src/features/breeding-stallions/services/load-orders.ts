import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { SemenOrder } from "../domain/orders-types";

/** Every semen order I sit on either side of: open ones first. */
export async function loadOrders(): Promise<Loaded<SemenOrder>> {
  const sb = await supabaseServer();
  return loadRows<SemenOrder>(sb.rpc("my_semen_orders"));
}
