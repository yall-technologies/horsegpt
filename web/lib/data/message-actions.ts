"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { MESSAGE_MAX, isUuid, type FormState } from "@features/social-feed";
import { deleteMessage, sendMessage, startThread } from "./messages";

// Server actions for private messages (left here for the Messages app to take into its folder in Phase 3 Track B).
export async function sendAction(_: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get("thread") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, MESSAGE_MAX);
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a message first." };
  const r = await sendMessage(thread, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/messages/${thread}`);
  return { done: true };
}

export async function startAction(_: FormState, form: FormData): Promise<FormState> {
  const to = String(form.get("to") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, MESSAGE_MAX);
  if (!isUuid(to)) return { error: "Pick who to message first." };
  if (!body) return { error: "Write a message first.", text: body };
  const me = await getMe();
  if (me?.userId === to) return { error: "That's you. Pick someone else." };
  const r = await startThread(to, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath("/messages");
  redirect(`/messages/${r.data}`);
}

export async function deleteMessageAction(form: FormData) {
  const id = String(form.get("message") ?? "");
  const thread = String(form.get("thread") ?? "");
  if (isUuid(id)) await deleteMessage(id);
  revalidatePath(`/messages/${isUuid(thread) ? thread : ""}`);
}

