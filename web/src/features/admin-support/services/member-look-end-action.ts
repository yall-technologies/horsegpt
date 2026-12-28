"use server";
import type { FormState } from "../components/reason-form";
import { isUuid } from "../domain/member-look-words";
import { isAdminNow } from "../server/admin";
import { staffSave } from "./staff-save";

export async function memberLookEndAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const look = String(f.get("look") ?? "");
  if (!isUuid(look)) return { error: "Reload the page and try again." };
  return staffSave("admin_impersonation_end", { p_session: look }, { path: "/admin/view-as", done: "This look is over." });
}
