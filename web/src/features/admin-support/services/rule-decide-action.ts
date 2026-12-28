"use server";
import { isUuid } from "../domain/member-look-words";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

const DONE: Record<string, string> = {
  yes: "Done. The change is made, or is made at its time.",
  no: "Done. The change is turned down.",
  cancel: "Done. The change is called off.",
};

/** The Owner's yes or no to a change that waits, or calling one off. */
export async function ruleDecideAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const plan = String(f.get("plan") ?? "");
  const answer = String(f.get("action") ?? "");
  const done = DONE[answer];
  if (!isUuid(plan) || !done) return { error: "Reload the page and try again." };
  return staffSave("admin_rule_decide", { p_plan: plan, p_answer: answer, p_note: r.reason }, { path: "/admin/settings", done });
}
