"use server";
import type { FormState } from "../components/reason-form";
import { isUuid } from "../domain/member-look-words";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

export async function staffPersonRemoveAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const user = String(f.get("user_id") ?? "");
  if (!isUuid(user)) return { error: "Reload the page and try again." };
  return staffSave("admin_staff_remove", { p_user: user, p_reason: r.reason }, { path: "/admin/staff", done: "Removed from staff. It is in the audit log." });
}
