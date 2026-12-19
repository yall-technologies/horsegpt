import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "@/lib/data/safe";

export type TeenThread = { thread_id: string; other_user: string | null; other_name: string | null; last_message_at: string | null; messages: number };

export async function teenThreads(teen: string) {
  return loadRows<TeenThread>((await supabaseServer()).rpc("guardian_teen_dm_threads", { p_teen: teen }));
}
