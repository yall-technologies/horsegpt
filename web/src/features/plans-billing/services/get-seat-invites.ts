import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { SeatInvite } from "../domain/team-seats";

export async function getSeatInvites() {
  const sb = await supabaseServer();
  return loadRows<SeatInvite>(sb.rpc("my_team_invites"));
}
