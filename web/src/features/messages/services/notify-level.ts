import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { NOTIFY_LEVELS, type NotifyLevel } from "../domain/notify-level";

// My alert level in one conversation (horsegpt.dm_notify_level); a failed read shows "all", today's behaviour.
export async function notifyLevel(threadId: string): Promise<NotifyLevel> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("dm_notify_level", { p_thread: threadId });
    return NOTIFY_LEVELS.find((l) => l === data) ?? "all";
  } catch {
    return "all";
  }
}
