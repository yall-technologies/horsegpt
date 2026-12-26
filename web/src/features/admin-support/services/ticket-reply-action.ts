"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "../components/reason-form";
import { isId } from "../domain/desk-view";
import { isAdminNow } from "../server/admin";
import { adminReplyTicket } from "../server/support";

const REPLY_MAX = 8000;

export async function ticketReplyAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("id") ?? "");
  const body = String(f.get("body") ?? "").trim();
  if (!isId(id)) return { error: "Reload the page and try again." };
  if (body.length < 2 || body.length > REPLY_MAX) return { error: "Write a reply first." };
  const r = await adminReplyTicket(id, body);
  if (!r.ok) return { error: r.error };
  revalidatePath(`/admin/support/${id}`);
  revalidatePath("/admin/support");
  return { done: "Reply sent. The member sees it in the app and by email." };
}
