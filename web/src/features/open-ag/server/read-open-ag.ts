import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { WebFindRow } from "../domain/web-finds";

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

/** The facts the AI saved from web pages, newest first. The same saved facts it answers from. */
export async function listOpenAgWebFinds() {
  const sb = await supabaseServer();
  return loadRows<WebFindRow>(
    sb.from("known_facts").select("id, subject_ref, field, value, web_sources!known_facts_source_id_fkey(url_canonical, domain)")
      .eq("created_via", "research").eq("status", "official").order("created_at", { ascending: false }).limit(PAGE),
  );
}
