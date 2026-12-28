import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { OffspringDeadline } from "../domain/offspring-types";

/** Incentive deadlines for the offspring of the stallions I work for. */
export async function loadOffspringDeadlines(parentId?: string): Promise<Loaded<OffspringDeadline>> {
  const sb = await supabaseServer();
  return loadRows<OffspringDeadline>(sb.rpc("offspring_deadlines", { p_parent: parentId ?? null }));
}
