import "server-only";
import { isAdminNow } from "@/lib/data/admin";

/** Shared first step of every AI accounts save: an admin, with a reason of at least 5 letters for the audit log. */
export async function adminReason(f: FormData): Promise<{ reason: string } | { error: string }> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim().slice(0, 500);
  return reason.length < 5 ? { error: "Write a reason of at least 5 letters. It goes in the audit log." } : { reason };
}
