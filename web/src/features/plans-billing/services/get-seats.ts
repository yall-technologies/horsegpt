import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Seat } from "../domain/team-seats";

export async function getSeats(subscriptionId: string) {
  const sb = await supabaseServer();
  return loadRows<Seat>(sb.rpc("team_seat_list", { p_sub: subscriptionId }));
}
