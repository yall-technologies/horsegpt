import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type CorralPost = {
  id: string; author_id: string; body: string; media_kind: string; created_at: string;
};

export async function loadFeed(): Promise<CorralPost[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("corral_feed", { p_limit: null });
  return (data ?? []) as CorralPost[];
}
