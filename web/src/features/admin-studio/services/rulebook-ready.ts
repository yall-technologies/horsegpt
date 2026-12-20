import { readAuditReasonMin } from "@core/policy/audit-reason";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function rulebookReady(reason: string) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  return null;
}
