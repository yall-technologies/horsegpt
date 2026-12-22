import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type BarnMessage = { id: string; sender_id: string; body: string; scrub_warned: boolean; created_at: string };

export async function loadThread(id: string): Promise<BarnMessage[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("barnline_messages").select("id, sender_id, body, scrub_warned, created_at")
    .eq("thread_id", id).order("created_at", { ascending: true });
  return (data ?? []) as BarnMessage[];
}
