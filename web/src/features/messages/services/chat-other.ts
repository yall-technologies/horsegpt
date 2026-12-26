import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The other person in one of my private chats, or null when it isn't mine or can't be read. */
export async function chatOther(chat: string): Promise<string | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("chat_other", { p_chat: chat });
  return typeof data === "string" ? data : null;
}
