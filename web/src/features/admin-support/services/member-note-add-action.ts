"use server";
import type { FormState } from "../components/reason-form";
import { isUuid } from "../domain/member-look-words";
import { NOTE_MAX, NOTE_MIN } from "../domain/staff-people";
import { isAdminNow } from "../server/admin";
import { staffSave } from "./staff-save";

export async function memberNoteAddAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const member = String(f.get("member") ?? "");
  const body = String(f.get("body") ?? "").trim();
  if (!isUuid(member)) return { error: "Reload the page and try again." };
  if (body.length < NOTE_MIN || body.length > NOTE_MAX) return { error: `Write a note of ${NOTE_MIN} to ${NOTE_MAX} letters.` };
  return staffSave("admin_note_add", { p_member: member, p_body: body }, { path: "/admin/members", done: "Note saved." });
}
