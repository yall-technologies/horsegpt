import "server-only";
import { supabaseService } from "@core/supabase/service";
import { orderPool } from "./order";
import { liveNumbers } from "@core/policy/live";
import { keyRests, restKey } from "./key-health";
import { orderedKeys } from "./platform-default";

// Called only when Admin allows cloud AI for web search (web-search.ts). Ollama web search keys, from the admin AI accounts pool (horsegpt.ai_search_accounts): healthy ollama.com accounts
// only, keys from Vault through the service role. Order follows share of traffic, like model tries. When the pool has no
// usable account, the platform default keys search instead (in the order Admin picked), the same as chat; those have no account.
export type SearchAccount = { account?: string; apiKey: string; failed?: (e: unknown) => void };
type Row = { account_id: string; share_of_traffic: number; api_key: string };
const ONE_LEVEL = 1;

export async function searchAccounts(): Promise<SearchAccount[]> {
  const { ai_platform_first_key: first, ai_account_cooldown_seconds: rest } = await liveNumbers(["ai_platform_first_key", "ai_account_cooldown_seconds"] as const);
  const keys = orderedKeys(process.env, first);
  const platform = keys.filter((k) => !keyRests(k.keyIndex, keys.length))
    .map(({ apiKey, keyIndex }) => ({ apiKey, failed: (e: unknown) => restKey(keyIndex, e, rest) }));
  const sb = supabaseService();
  if (!sb) return platform;
  const { data, error } = await sb.rpc("ai_search_accounts");
  if (error) console.error("ai pool (web search)", error.message);
  const pool = orderPool(((data ?? []) as Row[]).map((r) => ({ ...r, priority: ONE_LEVEL, share: r.share_of_traffic })))
    .map((r) => ({ account: r.account_id, apiKey: r.api_key }));
  return pool.length ? pool : platform;
}
