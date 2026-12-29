import "server-only";
import { checkEndpoint, isDevMockEndpoint } from "@core/net";
import { supabaseService } from "@core/supabase/service";
import { liveNumbers } from "@core/policy/live";
import { searchUrl } from "../ask-search";
import { orderPool } from "./order";
import { keyRests, restKey } from "./key-health";
import { orderedKeys } from "./platform-default";

// Web search accounts, from the admin AI accounts pool (horsegpt.ai_search_accounts): healthy accounts only, each asked at
// its own address, keys from Vault through the service role. Order follows share of traffic, like model tries. When the
// pool has no usable account, the platform default keys search instead (in the order Admin picked), the same as chat.
export type SearchAccount = { account?: string; apiKey: string; url: string; failed?: (e: unknown) => void };
type Row = { account_id: string; share_of_traffic: number; api_key: string };
const ONE_LEVEL = 1;
const OFFICIAL = searchUrl();

// Any address but the official one must be public, checked each time, the same rule as chat.
async function allowed(baseUrl: string): Promise<boolean> {
  if (searchUrl(baseUrl) === OFFICIAL || isDevMockEndpoint(baseUrl)) return true;
  const checked = await checkEndpoint(baseUrl);
  if (!checked.ok) console.error("ai pool (web search)", checked.reason);
  return checked.ok;
}

async function platformAccounts(): Promise<SearchAccount[]> {
  const { ai_platform_first_key: first, ai_account_cooldown_seconds: rest } = await liveNumbers(["ai_platform_first_key", "ai_account_cooldown_seconds"] as const);
  const baseUrl = process.env.OLLAMA_BASE_URL;
  if (baseUrl && !(await allowed(baseUrl))) return [];
  const keys = orderedKeys(process.env, first);
  return keys.filter((k) => !keyRests(k.keyIndex, keys.length))
    .map(({ apiKey, keyIndex }) => ({ apiKey, url: searchUrl(baseUrl), failed: (e: unknown) => restKey(keyIndex, e, rest) }));
}

export async function searchAccounts(): Promise<SearchAccount[]> {
  const sb = supabaseService();
  if (!sb) return platformAccounts();
  const [{ data, error }, { data: places }] = await Promise.all([sb.rpc("ai_search_accounts"), sb.from("ai_accounts").select("id,base_url")]);
  if (error) console.error("ai pool (web search)", error.message);
  const at = new Map(((places ?? []) as { id: string; base_url: string }[]).map((p) => [p.id, p.base_url]));
  const ordered = orderPool(((data ?? []) as Row[]).flatMap((r) => {
    const base_url = at.get(r.account_id);
    return base_url ? [{ ...r, base_url, priority: ONE_LEVEL, share: r.share_of_traffic }] : [];
  }));
  const safe = await Promise.all(ordered.map((r) => allowed(r.base_url)));
  const pool = ordered.filter((_, i) => safe[i]).map((r) => ({ account: r.account_id, apiKey: r.api_key, url: searchUrl(r.base_url) }));
  return pool.length ? pool : platformAccounts();
}
