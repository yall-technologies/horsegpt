"use server";
import { isUuid } from "@/lib/social-core";
import type { Result, SendExtra } from "../domain/types";
import { ask } from "../services/ask";

export async function sendMessage(chat: string, body: string, extra: SendExtra): Promise<Result<string>> {
  if (!isUuid(chat)) return { ok: false, code: "final", error: "Reload the page and try again." };
  const attachments = extra.attachments?.map(({ kind, path, name, alt, seconds }) => ({ kind, path, name, alt, seconds }));
  return ask<string>("msg_send", { p_chat: chat, p_body: body, p_extra: { ...extra, attachments: attachments ?? [] } });
}
