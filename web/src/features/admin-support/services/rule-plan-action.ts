"use server";
import { zonedToIso } from "@/lib/sales/auction";
import type { FormState } from "../components/reason-form";
import { parseRuleValue } from "../domain/rule-desk";
import { STAFF_ZONE } from "../domain/staff-zone";
import { adminReason } from "./admin-reason";
import { findRule } from "./find-rule";
import { staffSave } from "./staff-save";

/** Sets a change for later, or asks the Owner for one a helper may not make. */
export async function rulePlanAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const rule = await findRule(f);
  if (!rule) return { error: "That isn't here anymore. Reload the page." };
  const typed = parseRuleValue(rule, String(f.get("value") ?? ""));
  if ("error" in typed) return typed;
  const local = String(f.get("when") ?? "").trim();
  const at = local ? zonedToIso(local, STAFF_ZONE) : null;
  if (local && !at) return { error: "Pick a day and a time." };
  return staffSave<string>("admin_rule_plan",
    { p_source: rule.source, p_key: rule.rule_key, p_value: typed.value, p_reason: r.reason, p_run_at: at },
    { path: "/admin/settings", done: (a) => (a === "waiting" ? "Sent. The Owner sees it at the top of this page." : "Saved. The change is made at that time.") });
}
