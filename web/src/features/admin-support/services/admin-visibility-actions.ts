"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "../server/admin";
import { setFieldDefault } from "@/lib/data/horse-privacy";
import { isAudience } from "@/lib/horse-privacy";
import type { FormState } from "../components/reason-form";

// Admin changes the default "who can see" for horses whose owner hasn't picked. The database checks admin again
// and writes the audit log with the reason.
export async function setFieldDefaultAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const group = String(f.get("group_key") ?? "");
  const pick = String(f.get("audience") ?? "");
  const reason = String(f.get("reason") ?? "").trim().slice(0, 500);
  if (!/^[a-z_]{2,40}$/.test(group) || !isAudience(pick)) return { error: "Reload the page and try again." };
  const min = await readAuditReasonMin();
  if (reason.length < min) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const r = await setFieldDefault(group, pick, reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/visibility");
  return { done: "Saved. It applies from now on to anything whose owner hasn't picked." };
}
