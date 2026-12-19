import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

// Every earlier version of my message (horsegpt.dm_message_history; the sender and admins only).
export async function messageHistory(id: string) {
  const sb = await supabaseServer();
  return loadRows<{ old_body: string | null; edited_at: string }>(sb.rpc("dm_message_history", { p_message: id }));
}
