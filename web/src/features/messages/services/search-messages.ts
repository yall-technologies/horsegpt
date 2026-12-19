import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { ThreadKind } from "../domain/thread-kind";

// Search my own conversations' messages and voice transcripts (horsegpt.dm_search; two letters or more).
export type SearchHit = { thread_id: string; message_id: string; kind: ThreadKind; title: string | null; snippet: string; mine: boolean; created_at: string };

export async function searchMessages(q: string): Promise<Loaded<SearchHit>> {
  const sb = await supabaseServer();
  return loadRows<SearchHit>(sb.rpc("dm_search", { p_q: q }));
}
