import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { DeskRule, RuleSource } from "../domain/rule-desk";

export type RuleChange = { id: number; at: string; by_name: string; was: unknown; became: unknown; reason: string | null };
export type RulePlan = {
  id: string; source: RuleSource; rule_key: string; label: string | null; value: unknown; was: unknown; reason: string; status: "waiting" | "planned";
  run_at: string | null; asked_by_name: string | null; asked_by_me: boolean; asked_at: string;
};
export type RuleThen = { source: RuleSource; rule_key: string; now_value: unknown; then_value: unknown; changes: number };
export type AppAudience = { key: string; percent: number; roles: string[]; plans: string[] };

export async function deskRules() {
  return loadRows<DeskRule>((await supabaseServer()).rpc("admin_rules"));
}
export async function ruleHistory(source: RuleSource, key: string) {
  return loadRows<RuleChange>((await supabaseServer()).rpc("admin_rule_history", { p_source: source, p_key: key }));
}
export async function rulePlans() {
  return loadRows<RulePlan>((await supabaseServer()).rpc("admin_rule_plans"));
}
export async function rulesSince(at: string) {
  return loadRows<RuleThen>((await supabaseServer()).rpc("admin_rules_since", { p_at: at }));
}
export async function appAudience(key: string) {
  const r = await loadRows<AppAudience>((await supabaseServer()).rpc("admin_switch_audiences"));
  return r.rows.find((x) => x.key === key) ?? null;
}
export async function planChoices() {
  const sb = await supabaseServer();
  return loadRows<{ slug: string; name: string }>(sb.schema("horsegpt").from("plans").select("slug,name").order("name"));
}
