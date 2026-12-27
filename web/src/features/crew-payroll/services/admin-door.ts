import "server-only";
import { after, runDoor } from "@core/data/rows";
import { FIELD } from "../config/limits";
import { id, say, text, type FormResult } from "@core/forms/read";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "@features/admin-support/server";

/** Saves one Admin list row with its reason, which goes in the audit log. */
export async function adminDoor(fn: "admin_crew_pay_rule" | "admin_crew_paper_kind", f: FormData, row: Record<string, unknown>): Promise<FormResult> {
  if (!(await isAdminNow())) return say(false, "Only an admin can do that. Sign in again.");
  const reason = text(f, "reason", FIELD.answer), min = await readAuditReasonMin();
  if (reason.length < min) return say(false, `Write a reason of at least ${min} letters. It goes in the audit log.`);
  const r = await runDoor(fn, { p_id: id(f, "id"), p: row, p_reason: reason }, [
    [/HG_KEEP_FEDERAL/, "The federal rule stays on. States without their own rule use it."], [/duplicate key/, "That one is already on the list. Change the one that is there."],
  ]);
  return after(r, "Saved.", "/admin/crew-pay", "/crew/pay-run", "/crew/papers");
}
