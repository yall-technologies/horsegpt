"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "../server/admin";
import { decideSecondLook } from "../server/second-looks";
import type { FormState } from "../components/reason-form";

/** Puts a hidden item back, or keeps it hidden. The database checks the admin again and writes the log. */
export async function secondLookAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const action = String(f.get("action") ?? "");
  const reason = String(f.get("reason") ?? "").trim();
  if (action !== "restore" && action !== "keep") return { error: "Reload the page and try again." };
  if (reason.length < (await readAuditReasonMin())) return { error: "Write a reason that meets the audit reason minimum. It goes in the log." };
  const problem = await decideSecondLook(String(f.get("id") ?? ""), action, reason);
  if (problem) return { error: problem };
  revalidatePath("/admin/reports");
  revalidatePath("/admin/second-looks");
  revalidatePath("/studio/moderation");
  return { done: action === "restore" ? "It's back. The member was told." : "It stays hidden. The member was told." };
}
