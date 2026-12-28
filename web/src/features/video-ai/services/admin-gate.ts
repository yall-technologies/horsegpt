import "server-only";
import { isAdminNow } from "@features/admin-support/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";

const REASON_MAX = 500;
/** The first step of every staff save: staff only, with a reason long enough for the audit log. */
export async function adminGate(f: FormData): Promise<{ ok: true; reason: string } | { ok: false; error: string }> {
  if (!(await isAdminNow())) return { ok: false, error: "Only staff can do this. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim().slice(0, REASON_MAX);
  const min = await readAuditReasonMin();
  return reason.length < min ? { ok: false, error: `Write a reason of at least ${min} letters. It goes in the log.` } : { ok: true, reason };
}
