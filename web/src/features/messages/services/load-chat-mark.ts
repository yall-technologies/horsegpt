import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type ChatMark = { mark: string; every_seconds: number };

/** A short mark that changes when this chat, or the inbox when no chat is named, has something new. Null when it can't be read. */
export async function loadChatMark(chat: string | null): Promise<ChatMark | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("chat_mark", { p_chat: chat });
  return error ? null : ((data as ChatMark[])[0] ?? null);
}
