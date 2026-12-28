import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { readRuleId, type DeskRule } from "../domain/rule-desk";

/** The rule a form names, read fresh so the check uses today's range. Null when the form or the rule is wrong. */
export async function findRule(f: FormData): Promise<DeskRule | null> {
  const id = readRuleId(String(f.get("rule") ?? ""));
  if (!id) return null;
  const { data } = await (await supabaseServer()).rpc("admin_rules");
  return ((data ?? []) as DeskRule[]).find((r) => r.source === id.source && r.rule_key === id.key) ?? null;
}
