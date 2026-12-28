"use server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";
import { findRule } from "./find-rule";
import { staffSave } from "./staff-save";

/** Puts back the value a rule had before one change in its history. */
export async function rulePutBackAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const rule = await findRule(f);
  const change = Number(f.get("change"));
  if (!rule || !Number.isSafeInteger(change) || change < 1) return { error: "Reload the page and try again." };
  let answer = "";
  const saved = await staffSave<string>("admin_rule_put_back", { p_source: rule.source, p_key: rule.rule_key, p_change: change, p_reason: r.reason },
    { path: "/admin/settings", done: (a) => { answer = a; return a === "unchanged" ? "Nothing to change: it already has that value." : "Done. The older value is back."; } });
  return answer === "confirm_needed" ? { error: "This touches money. Press the button again within 10 minutes to turn it on." } : saved;
}
