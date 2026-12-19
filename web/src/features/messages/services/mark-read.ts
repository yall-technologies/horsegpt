import "server-only";
import { supabaseServer } from "@core/supabase/server";

export async function markRead(threadId: string) {
  try {
    const sb = await supabaseServer();
    await sb.rpc("dm_mark_read", { p_thread: threadId });
  } catch { /* reading still works */ }
}
