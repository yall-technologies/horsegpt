import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;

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
