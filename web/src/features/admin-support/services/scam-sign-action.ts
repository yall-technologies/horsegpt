"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "../server/admin";
import { saveScamSign, setScamSign } from "../server/scam-signs";
import type { FormState } from "../components/reason-form";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Adds a warning sign, or switches one on or off. Every change lands in the audit log with its reason. */
export async function scamSignAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const [id, action, reason] = [text(f, "id"), text(f, "action"), text(f, "reason")];
  if (reason.length < (await readAuditReasonMin())) return { error: "Write a longer reason. It goes in the audit log." };
  const { error } = id ? await setScamSign(id, action === "on", reason) : await saveScamSign(text(f, "kind"), text(f, "sign"), text(f, "why"), reason);
  if (error) return { error: /HG_BAD_SIGN|check constraint/.test(error.message) ? "Use at least 3 letters, or a web address such as example.com, and say why in a short sentence." : "That didn't save. Nothing changed. Try again." };
  revalidatePath("/admin/reports");
  revalidatePath("/studio/moderation");
  return { done: id ? (action === "on" ? "Switched on." : "Switched off.") : "Added. It counts from now on." };
}
