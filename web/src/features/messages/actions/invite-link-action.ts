"use server";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { chatAdminTool } from "../services/chat-admin-tool";

// "Show invite link" and "Make a new link" on Chat info: back to the page with the live link to copy.
export async function inviteLinkAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  if (!isUuid(thread)) return;
  const r = await chatAdminTool(form.get("reset") === "1" ? "reset_link" : "link", thread);
  redirect(r.ok && r.data ? `/messages/${thread}/info?link=${encodeURIComponent(r.data)}` : `/messages/${thread}/info?link=refused`);
}
