import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { JobWatchRow } from "../domain/job-words";

const PAGE = 50;
const FIELD_LIMIT = 500;

export type FieldRow = {
  id: string; target_entity_type: string; field_key: string; label: string; field_type: string; visibility_scope: string;
  scope_org_uuid: string | null; options_json: string[] | null; required_for_entry: boolean; sort_order: number;
  help_text: string | null; active: boolean;
};

/** Payment notices from Stripe that the app could not finish (plans, gifts, tickets, lessons, barn bills). */
export async function listFailedNotices() {
  const sb = await supabaseServer();
  return loadRows<{ event_id: string; kind: string; problem: string | null; tries: number; sent_at: string }>(sb.rpc("admin_failed_notices"));
}

export async function listDlq() {
  const sb = await supabaseServer();
  return loadRows<{ dlq_uuid: string; dedupe_key: string; error: string | null; status: string }>(
    sb.from("event_dlq").select("dlq_uuid, dedupe_key, error, status").eq("status", "open").limit(PAGE),
  );
}

export async function listJobs() {
  const sb = await supabaseServer();
  const read = await loadRows<JobWatchRow>(
    sb.from("job_watch").select("id, job_name, label, state, waiting_since, checked_at").order("job_name").limit(FIELD_LIMIT),
  );
  return { ...read, readAt: Date.now() };
}

export async function listFieldDefinitions() {
  const sb = await supabaseServer();
  return loadRows<FieldRow>(
    sb.from("dynamic_fields")
      .select("id, target_entity_type, field_key, label, field_type, visibility_scope, scope_org_uuid, options_json, required_for_entry, sort_order, help_text, active")
      .order("target_entity_type").order("sort_order").limit(FIELD_LIMIT),
  );
}

export async function listRedirects() {
  const sb = await supabaseServer();
  return loadRows<{ old_uuid: string; canonical_uuid: string; action: string }>(
    sb.from("uuid_redirects").select("old_uuid, canonical_uuid, action").limit(PAGE),
  );
}

export async function pingGraphRpcs() {
  const sb = await supabaseServer();
  await sb.rpc("graph_resolve_uuid", { p_uuid: "00000000-0000-0000-0000-000000000000" });
  await sb.rpc("graph_traverse", { p_start: "00000000-0000-0000-0000-000000000000", p_relation: null, p_cursor: null, p_limit: null });
  await sb.from("sharing_ledger").select("share_uuid, status").limit(1);
  await sb.from("graph_edges").select("edge_uuid, relation_type").limit(1);
  await sb.from("things").select("thing_uuid, entity_type").limit(1);
}

export async function readGraphHealth() {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("graph_health_check");
  if (error) return { state: "missing" as const, drift: 0, orphan_edges: 0, id_number_unsynced: 0 };
  const row = (Array.isArray(data) ? data[0] : data) as {
    drift?: number; orphan_edges?: number; id_number_unsynced?: number;
  } | null;
  return {
    state: "ok" as const,
    drift: row?.drift ?? 0,
    orphan_edges: row?.orphan_edges ?? 0,
    id_number_unsynced: row?.id_number_unsynced ?? 0,
  };
}
