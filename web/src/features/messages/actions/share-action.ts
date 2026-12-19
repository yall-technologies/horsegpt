"use server";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { sendMessage } from "../services/send-message";

// Share to a chat: sends what another app shared (words and link) to the chat I picked, then opens it.
export async function shareAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(thread) || !body) redirect("/messages/share?error=1");
  const clientId = String(form.get("client_id") ?? "");
  const r = await sendMessage(thread, body, isUuid(clientId) ? clientId : null);
  redirect(r.ok ? `/messages/${thread}` : `/messages/share?error=1&text=${encodeURIComponent(body)}`);
}
