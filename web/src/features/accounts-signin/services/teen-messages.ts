import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type TeenMessage = { id: string; from_teen: boolean; body: string | null; attachments: unknown; created_at: string; hidden: boolean };

export async function teenMessages(teen: string, thread: string) {
  return loadRows<TeenMessage>((await supabaseServer()).rpc("guardian_teen_dm_messages", { p_teen: teen, p_thread: thread, p_limit: 200 }));
}
