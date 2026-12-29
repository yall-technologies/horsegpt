"use server";
import { getMe } from "@core/supabase/server";
import { isUuid } from "@/lib/social-core";
import type { Result, SendExtra } from "../domain/types";
import { ask } from "../services/ask";

/** from is the member the screen was opened for. When somebody else has signed in on this phone since, nothing goes out under their name. */
export async function sendMessage(from: string, chat: string, body: string, extra: SendExtra): Promise<Result<string>> {
  if (!isUuid(chat)) return { ok: false, code: "final", error: "Reload the page and try again." };
  if ((await getMe())?.userId !== from) return { ok: false, error: "Someone else is signed in on this phone now." };
  const attachments = extra.attachments?.map(({ kind, path, name, alt, seconds }) => ({ kind, path, name, alt, seconds }));
  const sent = await ask<string>("msg_send", { p_chat: chat, p_body: body, p_extra: { ...extra, attachments: attachments ?? [] } });
  if (sent.ok || sent.code !== "missing") return sent;
  const group = await ask<string>("group_chat_send", { p_group: chat, p_body: body });
  if (group.ok || group.code !== "missing") return group;
  return ask<string>("barnline_send", { p_thread: chat, p_body: body, p_warned: false });
}
