import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { SharedLocation } from "../domain/location";

// Shared spots among one screen of messages (horsegpt.dm_locations_for). A failed read shows the plain message.
export async function locationsFor(ids: string[]): Promise<Map<string, SharedLocation>> {
  if (ids.length === 0) return new Map();
  try {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("dm_locations_for", { p_ids: ids });
    return new Map(((data ?? []) as SharedLocation[]).map((l) => [l.message_id, l]));
  } catch {
    return new Map();
  }
}
