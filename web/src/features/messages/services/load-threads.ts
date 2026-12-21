import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type BarnThread = { id: string; member_a: string; member_b: string; created_at: string };

export async function loadThreads(): Promise<BarnThread[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("barnline_threads").select("id, member_a, member_b, created_at").order("created_at", { ascending: false });
  return (data ?? []) as BarnThread[];
}
