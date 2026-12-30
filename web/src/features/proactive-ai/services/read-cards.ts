import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { ProactiveCard } from "../domain/nudge-cards";

/** Looks through the member's records if it is time to, then gives the cards waiting for them. */
export async function readCards() {
  const sb = await supabaseServer();
  await sb.rpc("proactive_refresh");
  return loadRows<ProactiveCard>(sb.rpc("proactive_cards"));
}
