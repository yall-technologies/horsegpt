import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { TeamPageRow } from "../domain/invite-program";

/** Pages whose team this member may add people to. */
export async function loadTeamPages(): Promise<TeamPageRow[]> {
  const sb = await supabaseServer();
  return (await loadRows<TeamPageRow>(sb.rpc("my_team_pages"))).rows;
}
