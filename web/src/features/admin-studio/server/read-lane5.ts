import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;
const CONTROL_PAGE = PAGE + PAGE;

export async function listSpecialists() {
  const sb = await supabaseServer();
  return loadRows<{ slug: string; label: string; system_prompt: string; model_route: string; allowed_tool_keys: string[]; max_hops: number; enabled: boolean; owner_only: boolean }>(
    sb.from("ai_specialists").select("slug, label, system_prompt, model_route, allowed_tool_keys, max_hops, enabled, owner_only").limit(PAGE),
  );
}

export async function listAiTools() {
  const sb = await supabaseServer();
  return loadRows<{ tool_key: string; app_id: string; risk_tier: string; enabled: boolean; always_on: boolean; ai_tools: string[]; words: string[]; pages: string[] }>(
    sb.from("ai_tool_registry").select("tool_key, app_id, risk_tier, enabled, always_on, ai_tools, words, pages").order("tool_key").limit(PAGE),
  );
}

export async function listStudioControls(q?: string) {
  const sb = await supabaseServer();
  const call = sb.from("studio_controls").select("control_key, group_key, label, enabled, value_text").order("control_key").limit(CONTROL_PAGE);
  const loaded = await loadRows<{ control_key: string; group_key: string; label: string; enabled: boolean; value_text: string }>(call);
  if (!q) return loaded;
  const needle = q.toLowerCase();
  return { ...loaded, rows: loaded.rows.filter((r) => r.control_key.includes(needle) || r.label.toLowerCase().includes(needle) || r.group_key.includes(needle)) };
}

export async function listRuntimeSettings() {
  const sb = await supabaseServer();
  return loadRows<{ key: string; value_int: number | null; value_text: string | null; label: string }>(
    sb.from("ai_runtime_settings").select("key, value_int, value_text, label").limit(PAGE),
  );
}

export async function listSloRules() {
  const sb = await supabaseServer();
  return loadRows<{ rule_key: string; label: string; threshold_int: number; enabled: boolean }>(
    sb.from("slo_rules").select("rule_key, label, threshold_int, enabled").limit(PAGE),
  );
}

export async function listEveningReports() {
  const sb = await supabaseServer();
  return loadRows<{ report_day: string; drift: number; status: string }>(
    sb.from("evening_reports").select("report_day, drift, status").limit(PAGE),
  );
}

export async function listViewAsSessions() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; member_user_id: string; blurred: boolean; status: string; created_at: string }>(
    sb.from("view_as_sessions")
      .select("id, member_user_id, blurred, status, created_at")
      .order("created_at", { ascending: false })
      .limit(PAGE),
  );
}

export async function listKillSwitchStepups() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; control_key: string; hardware_ok: boolean; status: string; created_at: string }>(
    sb.from("kill_switch_stepup")
      .select("id, control_key, hardware_ok, status, created_at")
      .order("created_at", { ascending: false })
      .limit(PAGE),
  );
}
