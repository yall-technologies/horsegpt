"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "../components/reason-form";
import { isId } from "../domain/desk-view";
import { isAdminNow } from "../server/admin";
import { adminReplyTicket } from "../server/support";

const NOTE_MAX = 8000;

/** A note on a ticket that the member never sees. */
export async function ticketNoteAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("id") ?? "");
  const body = String(f.get("note") ?? "").trim();
  if (!isId(id)) return { error: "Reload the page and try again." };
  if (body.length < 2 || body.length > NOTE_MAX) return { error: "Write the note first." };
  const r = await adminReplyTicket(id, body, true);
  if (!r.ok) return { error: "The note didn't save. Your words are still here. Try again." };
  revalidatePath(`/admin/support/${id}`);
  return { done: "Note saved. Only staff can see it." };
}
