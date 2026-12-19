"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { sendMessage } from "../services/send-message";
import { topicTool } from "../services/topic-tool";
import { askHorseGpt } from "../domain/ai-chat";
import { askHorseGptFrom } from "../services/ask-horsegpt";
import { scheduleMessage } from "../services/schedule-message";
import { REPEATS } from "../domain/repeat";
import { hasMarks } from "../domain/rich-text";
import { switchOn } from "../services/switch-on";
import { headers } from "next/headers";
import { safetyTool } from "../services/safety-tool";

// Send box in a conversation. With a send_at time it schedules instead; a quoted reply carries reply_to and goes back
// to the plain conversation; a side-thread answer carries thread_root. Every rule is checked by the database. The
// topic post carries topic; "@HorseGPT ..." asks HorseGPT instead of sending (the answer is a draft only I can post). The phone-made id (client_id) stays the same on Retry, so a send that reached the server before the signal dropped
// isn't doubled.
export async function sendMessageAction(_: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get("thread") ?? "");
  const body = String(form.get("body") ?? "").trim();
  const clientId = String(form.get("client_id") ?? "");
  const replyTo = String(form.get("reply_to") ?? "");
  const root = String(form.get("thread_root") ?? "");
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a message first." };
  const question = askHorseGpt(body);
  if (question) {
    const href = await askHorseGptFrom(thread, question);
    if (typeof href !== "string") return { error: href.error, text: body };
    redirect(href);
  }
  const sendAt = String(form.get("send_at") ?? "");
  if (sendAt && !Number.isNaN(Date.parse(sendAt))) {
    const repeat = REPEATS.find((x) => x.key === form.get("repeat"))?.key ?? "none";
    const s = await scheduleMessage(thread, body, new Date(sendAt).toISOString(), repeat);
    if (!s.ok) return { error: s.error, text: body };
    revalidatePath("/messages/scheduled");
    return { done: true, note: "Scheduled. See it in Messages, Scheduled." };
  }
  const inThread = isUuid(root);
  const rich = hasMarks(body) && (await switchOn("messages_rich_text_on"));
  const topic = String(form.get("topic") ?? "");
  if (isUuid(topic)) {
    const t = await topicTool("post", { topic, body, clientId: isUuid(clientId) ? clientId : null, rich });
    if (!t.ok) return { error: t.error, text: body };
    revalidatePath(`/messages/${thread}/topics/${topic}`);
    return { done: true };
  }
  const r = await sendMessage(thread, body, isUuid(clientId) ? clientId : null, inThread ? root : isUuid(replyTo) ? replyTo : null, inThread, rich);
  if (!r.ok) return { error: r.error, text: body };
  const country = (await headers()).get("x-vercel-ip-country");
  if (country) await safetyTool("country", { country });
  revalidatePath(`/messages/${thread}`);
  if (inThread) revalidatePath(`/messages/${thread}/t/${root}`);
  else if (isUuid(replyTo)) redirect(`/messages/${thread}`);
  return { done: true };
}
