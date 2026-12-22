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

export async function listOpenAgCircles() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; connection_code: string; circle_name: string; status: string }>(
    sb.from("open_ag_circles").select("id, connection_code, circle_name, status").limit(PAGE),
  );
}

export async function listOpenAgWebFinds() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; fact_key: string; source_url: string; verified: boolean }>(
    sb.from("open_ag_web_finds").select("id, fact_key, source_url, verified").limit(PAGE),
  );
}
