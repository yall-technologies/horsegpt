import "server-only";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

/** The admin's reason from a form, or the sentence that says what is wrong with it. */
export async function auditReason(f: FormData): Promise<{ reason: string } | { error: string }> {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  return reasonOk(reason, min) ? { reason } : { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
}
