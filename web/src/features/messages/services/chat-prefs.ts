import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type ChatPrefs = { showTyping: boolean; showOnline: boolean };

// My "typing" and "online" choices (horsegpt.dm_chat_prefs; Admin defaults until I choose). A failed read hides both.
export async function chatPrefs(): Promise<ChatPrefs> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("dm_chat_prefs");
    const row = (Array.isArray(data) ? data[0] : null) as { show_typing: boolean; show_online: boolean } | null;
    return { showTyping: Boolean(row?.show_typing), showOnline: Boolean(row?.show_online) };
  } catch {
    return { showTyping: false, showOnline: false };
  }
}
