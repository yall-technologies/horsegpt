"use server";
import { revalidatePath } from "next/cache";
import { isAdminNow } from "@/lib/data/admin";
import { setFieldDefault } from "@/lib/data/horse-privacy";
import { isAudience } from "@/lib/horse-privacy";
import type { FormState } from "@/components/admin/reason-form";

// Admin changes the default "who can see" for horses whose owner hasn't picked. The database checks admin again
// and writes the audit log with the reason.
export async function setFieldDefaultAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const group = String(f.get("group_key") ?? "");
  const pick = String(f.get("audience") ?? "");
  const reason = String(f.get("reason") ?? "").trim().slice(0, 500);
  if (!/^[a-z_]{2,40}$/.test(group) || !isAudience(pick)) return { error: "Reload the page and try again." };
  if (reason.length < 5) return { error: "Write a reason of at least 5 letters. It goes in the audit log." };
  const r = await setFieldDefault(group, pick, reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/horse-privacy");
  return { done: "Saved. Horses whose owner hasn't picked follow the new default now." };
}
