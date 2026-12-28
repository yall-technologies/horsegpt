import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Offspring } from "../domain/offspring-types";

/** A stallion's or mare's offspring. Whoever keeps the page also gets hidden ones and horses that only name this parent. */
export async function loadOffspring(parentId: string): Promise<Loaded<Offspring>> {
  const sb = await supabaseServer();
  return loadRows<Offspring>(sb.rpc("offspring_list", { p_parent: parentId }));
}
