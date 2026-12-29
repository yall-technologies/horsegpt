"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { isUuid } from "@/lib/social-core";
import type { FormResult } from "../domain/form-result";
import { ask } from "../services/ask";

/** Opens the chat with a member (or the one already there) and sends the first message. */
export async function startChat(_: FormResult, form: FormData): Promise<FormResult> {
  const to = String(form.get("to") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(to)) return { error: "Pick who to message first." };
  if (!body) return { error: "Write a message first." };
  if ((await getMe())?.userId === to) return { error: "That's you. Pick someone else." };
  const opened = await ask<string>("dm_open", { p_user: to });
  const chat = opened.ok || opened.code !== "missing" ? opened : await ask<string>("barnline_open_thread", { p_other: to });
  if (!chat.ok) return { error: chat.error };
  const sent = await ask("msg_send", { p_chat: chat.data, p_body: body });
  if (!sent.ok) return { error: sent.error };
  revalidatePath("/messages");
  redirect(`/messages/${chat.data}`);
}
