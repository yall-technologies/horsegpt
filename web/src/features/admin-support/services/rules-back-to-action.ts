"use server";
import { zonedToIso } from "@/lib/sales/auction";
import type { FormState } from "../components/reason-form";
import { STAFF_ZONE } from "../domain/staff-zone";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

/** The Owner puts every rule back to how it was at one time. */
export async function rulesBackToAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const at = zonedToIso(String(f.get("at") ?? ""), STAFF_ZONE);
  if (!at) return { error: "Pick a day and a time." };
  return staffSave<number>("admin_rules_back_to", { p_at: at, p_reason: r.reason },
    { path: "/admin/settings", done: (n) => (n === 1 ? "Done. 1 rule is back." : `Done. ${n} rules are back.`) });
}
