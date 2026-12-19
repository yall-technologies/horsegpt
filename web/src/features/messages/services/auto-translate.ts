import "server-only";
import { supabaseServer } from "@core/supabase/server";

// My auto-translate language for one conversation (horsegpt.dm_auto_translate), or null when off.
export async function autoTranslate(threadId: string): Promise<string | null> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("dm_auto_translate", { p_thread: threadId });
    return typeof data === "string" && data ? data : null;
  } catch {
    return null;
  }
}
