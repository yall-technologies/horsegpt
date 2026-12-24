import "server-only";
import { loadAllRows } from "@core/data/all-rows";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { AskRow, RoadmapItemRow, RuleRow, SwitchRow } from "../domain/studio-rows";

export async function listAsks() {
  const sb = await supabaseServer();
  return loadRows<AskRow>(sb.from("starter_asks").select("*").order("created_at", { ascending: true }));
}

export async function listSwitches() {
  const sb = await supabaseServer();
  return loadRows<SwitchRow>(sb.from("feature_flags").select("key, enabled, description").order("key", { ascending: true }));
}

export async function listRules() {
  const sb = await supabaseServer();
  return loadRows<RuleRow>(sb.from("system_settings").select("key, value, label, description").like("key", "rule_%").order("key", { ascending: true }));
}

export async function listRoadmapItems() {
  const sb = await supabaseServer();
  return loadAllRows((from, to) => loadRows<RoadmapItemRow>(
    sb
      .from("roadmap_items")
      .select("id, item_id, kind, parent_id, sequence_order, pillar, title, spec, source_citation, status, schema_migrated, ui_wired, e2e_tested, gate_sh_passed, prod_sha_verified, live_commit_sha, updated_at")
      .order("sequence_order", { ascending: true })
      .order("item_id", { ascending: true })
      .range(from, to)
  ));
}
