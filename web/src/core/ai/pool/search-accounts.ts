import "server-only";
import { supabaseService } from "@core/supabase/service";
import { orderPool } from "./order";

// Ollama web search keys, from the admin AI accounts pool (horsegpt.ai_search_accounts): healthy ollama.com accounts
// only, keys from Vault through the service role. Order follows share of traffic, like model tries.
export type SearchAccount = { account: string; apiKey: string };
type Row = { account_id: string; share_of_traffic: number; api_key: string };
const ONE_LEVEL = 1;

export async function searchAccounts(): Promise<SearchAccount[]> {
  const sb = supabaseService();
  if (!sb) return [];
  const { data, error } = await sb.rpc("ai_search_accounts");
  if (error) throw new Error(`AI pool (web search): ${error.message}`);
  return orderPool(((data ?? []) as Row[]).map((r) => ({ ...r, priority: ONE_LEVEL, share: r.share_of_traffic })))
    .map((r) => ({ account: r.account_id, apiKey: r.api_key }));
}
