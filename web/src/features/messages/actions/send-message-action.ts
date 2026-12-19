"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { sendMessage } from "../services/send-message";

// Send box in a conversation (a quoted reply carries reply_to and goes back to the plain conversation; a side-thread answer carries thread_root). Length and every other rule are checked by the database (dm_send_ex). The phone-made
// id (client_id) stays the same on Retry, so a send that reached the server before the signal dropped isn't doubled.
export async function sendMessageAction(_: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get("thread") ?? "");
  const body = String(form.get("body") ?? "").trim();
  const clientId = String(form.get("client_id") ?? "");
  const replyTo = String(form.get("reply_to") ?? "");
  const root = String(form.get("thread_root") ?? "");
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a message first." };
  const inThread = isUuid(root);
  const r = await sendMessage(thread, body, isUuid(clientId) ? clientId : null, inThread ? root : isUuid(replyTo) ? replyTo : null, inThread);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/messages/${thread}`);
  if (inThread) revalidatePath(`/messages/${thread}/t/${root}`);
  else if (isUuid(replyTo)) redirect(`/messages/${thread}`);
  return { done: true };
}
