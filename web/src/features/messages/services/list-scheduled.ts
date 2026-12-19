import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { Repeat } from "../domain/repeat";

export type Scheduled = {
  id: string; thread_id: string; body: string | null; send_at: string; repeat_rule: Repeat; status: "waiting" | "paused";
  paused_reason: string | null; last_sent_at: string | null;
};

// My messages waiting to go out (or paused with the reason), soonest first (horsegpt.dm_scheduled_mine).
export async function listScheduled(threadId: string | null = null) {
  const sb = await supabaseServer();
  return loadRows<Scheduled>(sb.rpc("dm_scheduled_mine", { p_thread: threadId }));
}
