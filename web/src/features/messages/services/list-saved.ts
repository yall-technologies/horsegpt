import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type SavedMessage = { message_id: string; thread_id: string; sender_name: string; body: string | null; created_at: string; saved_at: string };

// My saved messages, newest first, one page (horsegpt.dm_saved_list; page size is the Admin thread page).
export async function listSaved(before: string | null) {
  const sb = await supabaseServer();
  return loadRows<SavedMessage>(sb.rpc("dm_saved_list", { p_before: before }));
}
