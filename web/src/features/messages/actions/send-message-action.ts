"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { sendMessage } from "../services/send-message";

// Send box in a conversation (a reply carries reply_to and goes back to the plain conversation). Length and every other rule are checked by the database (dm_send_ex). The phone-made
// id (client_id) stays the same on Retry, so a send that reached the server before the signal dropped isn't doubled.
export async function sendMessageAction(_: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get("thread") ?? "");
  const body = String(form.get("body") ?? "").trim();
  const clientId = String(form.get("client_id") ?? "");
  const replyTo = String(form.get("reply_to") ?? "");
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a message first." };
  const r = await sendMessage(thread, body, isUuid(clientId) ? clientId : null, isUuid(replyTo) ? replyTo : null);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/messages/${thread}`);
  if (isUuid(replyTo)) redirect(`/messages/${thread}`);
  return { done: true };
}
