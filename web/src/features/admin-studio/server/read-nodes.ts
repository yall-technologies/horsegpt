import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PATHWAYS_PER_PAGE = 50;
const FOUND_LIMIT = 25;
const LINK_LIMIT = 200;

export type PathwayRow = { pathway_uuid: string; pathway_key: string; enabled: boolean; description: string; source_app: string };
export type NodeRow = { thing_uuid: string; entity_type: string; kind: string | null; label: string | null; home_table: string; claim_status: string };
export type NodeLinkRow = {
  edge_uuid: string; relation: string; other_uuid: string | null; other_label: string | null; other_kind: string | null;
  other_table: string | null; active: boolean; since: string;
};

/** Only letters, digits, spaces and dashes reach the filter, so a search can't change the query. */
const searchTerm = (q: string) => q.replace(/[^\p{L}\p{N} -]/gu, " ").trim().replace(/[ -]+/g, "%");

/** One page of the switchboard, plus whether there is a next page. */
export async function listPathways(q: string, page: number) {
  const sb = await supabaseServer();
  const from = (page - 1) * PATHWAYS_PER_PAGE;
  let query = sb.from("graph_pathways").select("pathway_uuid, pathway_key, enabled, description, source_app");
  const term = searchTerm(q);
  if (term) query = query.or(`pathway_key.ilike.%${term}%,description.ilike.%${term}%`);
  const found = await loadRows<PathwayRow>(query.order("pathway_key").range(from, from + PATHWAYS_PER_PAGE));
  return { ...found, rows: found.rows.slice(0, PATHWAYS_PER_PAGE), more: found.rows.length > PATHWAYS_PER_PAGE };
}

/** By UUID, by name, or by table name. */
export async function findNodes(query: string) {
  const sb = await supabaseServer();
  return loadRows<NodeRow>(sb.rpc("admin_find_nodes", { p_query: query, p_limit: FOUND_LIMIT }));
}

export async function readNodeLinks(node: string) {
  const sb = await supabaseServer();
  return loadRows<NodeLinkRow>(sb.rpc("admin_node_links", { p_node: node, p_limit: LINK_LIMIT }));
}
