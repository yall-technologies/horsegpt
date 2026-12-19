import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type Pin = { id: string; sender_name: string; body: string; pinned_at: string };

// The conversation's pinned messages, newest pin first (horsegpt.dm_pins).
export async function listPins(threadId: string) {
  const sb = await supabaseServer();
  return loadRows<Pin>(sb.rpc("dm_pins", { p_thread: threadId }));
}
