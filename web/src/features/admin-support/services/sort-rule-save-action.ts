"use server";
import type { FormState } from "../components/reason-form";
import { parseRule } from "../domain/desk-rule";
import { isId } from "../domain/desk-view";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

/** Adds or changes a rule that sorts new tickets. The "off" and "on" buttons save the form and switch the rule. */
export async function saveSortRuleAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const id = String(f.get("id") ?? "");
  const who = String(f.get("who") ?? "");
  const button = f.get("action");
  if ((id && !isId(id)) || (who && !isId(who))) return { error: "Reload the page and try again." };
  const text = (k: string) => String(f.get(k) ?? "");
  const parsed = parseRule({
    name: text("name"), topics: f.getAll("topics").map(String), words: text("words"), child: text("child"), urgency: text("urgency"),
    who, label: text("label"), order: text("order"), active: button === "on" || (button !== "off" && text("active") === "1"),
  });
  if ("error" in parsed) return parsed;
  const done = button === "off" ? "Saved. The rule is off." : button === "on" ? "Saved. The rule is on." : "Saved.";
  return staffSave("admin_sort_rule_save", { p_id: id || null, p_rule: parsed.rule, p_reason: r.reason }, { path: "/admin/support-sorting", done });
}
