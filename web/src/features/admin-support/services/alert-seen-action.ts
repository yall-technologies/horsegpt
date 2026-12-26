"use server";
import type { FormState } from "../components/reason-form";
import { isAdminNow } from "../server/admin";
import { staffSave } from "./staff-save";

export async function alertSeenAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("alert") ?? "");
  if (!id) return { error: "That alert isn't here anymore. Reload the page." };
  return staffSave("admin_ack_alert", { p_alert: id }, { path: "/admin/alerts", done: "Marked as seen." });
}
