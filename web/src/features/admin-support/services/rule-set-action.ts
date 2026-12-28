"use server";
import type { FormState } from "../components/reason-form";
import { parseRuleValue } from "../domain/rule-desk";
import { adminReason } from "./admin-reason";
import { findRule } from "./find-rule";
import { staffSave } from "./staff-save";

/** Saves one rule now. A switch that touches money needs a second press by the Owner before money can move. */
export async function ruleSetAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const rule = await findRule(f);
  if (!rule) return { error: "That isn't here anymore. Reload the page." };
  const typed = parseRuleValue(rule, String(f.get("value") ?? ""));
  if ("error" in typed) return typed;
  let was: unknown;
  try { was = JSON.parse(String(f.get("was") ?? "")); } catch { return { error: "Reload the page and try again." }; }
  let answer = "";
  const saved = await staffSave<string>("admin_rule_set",
    { p_source: rule.source, p_key: rule.rule_key, p_value: typed.value, p_reason: r.reason, p_was: was },
    { path: "/admin/settings", done: (a) => { answer = a; return a === "unchanged" ? "Nothing to save: it already has that value." : "Saved. It works right away."; } });
  return answer === "confirm_needed" ? { error: `This touches money. Press Save again within 10 minutes to turn it ${typed.value ? "on" : "off"}.` } : saved;
}
