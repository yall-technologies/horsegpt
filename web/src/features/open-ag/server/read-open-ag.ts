import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;

export async function listOpenAgTools() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; mcp_name: string; enabled: boolean }>(
    sb.from("open_ag_tools").select("id, mcp_name, enabled").limit(PAGE),
  );
}
