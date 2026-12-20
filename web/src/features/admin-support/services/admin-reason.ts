import "server-only";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "../server/admin";

/** Shared first step of every AI accounts save: an admin, with a reason that meets the audit_reason_min row. */
export async function adminReason(f: FormData): Promise<{ reason: string } | { error: string }> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim().slice(0, 500);
  const min = await readAuditReasonMin();
  return reason.length < min ? { error: `Write a reason of at least ${min} letters. It goes in the audit log.` } : { reason };
}
