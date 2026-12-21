import "server-only";
import { supabaseServer } from "@core/supabase/server";

export async function claimTokenFor(entity: string): Promise<string | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("graph_claim_invite", { p_entity: entity });
  return typeof data === "string" ? data : null;
}
