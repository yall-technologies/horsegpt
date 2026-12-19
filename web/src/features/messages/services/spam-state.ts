import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { switchOn } from "./switch-on";

// Whether I marked this chat as spam (null when the Spam folder is off). Reads my own membership row only.
export async function spamState(thread: string): Promise<boolean | null> {
  if (!(await switchOn("messages_spam_on"))) return null;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("dm_inbox_view", { p_box: "spam", p_filter: null, p_folder: null });
  return Array.isArray(data) && data.some((r: { thread_id: string }) => r.thread_id === thread);
}
