import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { TeamInvite } from "../domain/team-seats";

/** Business seats held for my email that I haven't taken yet. */
export async function getTeamInvites() {
  const sb = await supabaseServer();
  return loadRows<TeamInvite>(sb.rpc("my_team_invites"));
}
