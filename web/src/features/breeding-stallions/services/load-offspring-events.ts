import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { NearEvent } from "../domain/offspring-types";

export async function loadOffspringEvents(parentId: string): Promise<Loaded<NearEvent>> {
  const sb = await supabaseServer();
  return loadRows<NearEvent>(sb.rpc("offspring_events", { p_parent: parentId }));
}
