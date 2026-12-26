"use server";
import type { FormState } from "../components/reason-form";
import { isUuid } from "../domain/member-look-words";
import { isAdminNow } from "../server/admin";
import { staffSave } from "./staff-save";

export async function memberNoteRemoveAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const note = String(f.get("note") ?? "");
  if (!isUuid(note)) return { error: "Reload the page and try again." };
  return staffSave("admin_note_remove", { p_note: note }, { path: "/admin/members", done: "Note removed." });
}
