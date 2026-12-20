import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { AskRow, RuleRow, SwitchRow } from "../domain/studio-rows";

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
