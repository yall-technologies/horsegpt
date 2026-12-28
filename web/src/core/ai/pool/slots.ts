import "server-only";
import { supabaseService } from "@core/supabase/service";
import { liveNumbers } from "@core/policy/live";
import { makeProvider, type BillingSource, type ChatModel, type ProviderKind } from "../port";
import { orderPool } from "./order";
import { keyRests, restKey } from "./key-health";
import { fallbackModels } from "./fallback-models";
import { platformKeys, platformPicks, type FallbackRoute } from "./platform-default";

// The models to try for one preset, best first, read from the admin pool (horsegpt.ai_pool). Keys come from Vault
// through the service role only. Healthy accounts only: the circuit breaker keeps cooling ones out.
// When the pool has no usable account at all, the platform default (server environment keys) answers instead, so chat
// stays up until an admin adds accounts. Each use of it is logged.
export type Slot = { label: string; model: ChatModel; billing: BillingSource; account?: string; rests?: () => boolean; failed?: (e: unknown) => void };
type Row = { account_id: string; account_label: string; kind: ProviderKind; base_url: string; share_of_traffic: number; model_id: string; priority: number; api_key: string };

/** down: no AI account could take the job at all. Not down: one looked at it and couldn't do it. */
export class NoModelAvailable extends Error {
  constructor(message: string, readonly down = true) { super(message); }
}

const FALLBACK_ROUTES: readonly string[] = ["fast", "tools", "deep", "vision"];

async function platformSlots(preset: string, why: string): Promise<Slot[]> {
  const dials = await liveNumbers(["ai_platform_first_key", "ai_account_cooldown_seconds"] as const);
  const keyCount = platformKeys(process.env).length;
  const picks = FALLBACK_ROUTES.includes(preset) ? platformPicks(preset as FallbackRoute, process.env, await fallbackModels(), Infinity, dials.ai_platform_first_key) : [];
  if (picks.length === 0) throw new NoModelAvailable(`No healthy AI account serves "${preset}" (${why}). Check Admin > AI accounts.`);
  console.warn("ai pool: using platform default account", preset, why);
  return Promise.all(picks.map(async (p) => {
    const provider = await makeProvider({ kind: "ollama", apiKey: p.apiKey, baseUrl: process.env.OLLAMA_BASE_URL, label: "Platform default", billing: "platform" });
    return { label: `ollama/${p.model}${p.keyIndex ? " (backup key)" : ""}`, model: provider.chatModel(p.model), billing: provider.billing,
      rests: () => keyRests(p.keyIndex, keyCount), failed: (e: unknown) => restKey(p.keyIndex, e, dials.ai_account_cooldown_seconds) };
  }));
}

export async function poolSlots(preset: string): Promise<Slot[]> {
  const sb = supabaseService();
  if (!sb) return platformSlots(preset, "no server key for the pool");
  const [{ data, error }, dials] = await Promise.all([
    sb.rpc("ai_pool", { p_preset: preset }),
    liveNumbers(["ai_max_tries"] as const),
  ]);
  if (error) return platformSlots(preset, `pool error: ${error.message}`);
  const rows = orderPool(((data ?? []) as Row[]).map((r) => ({ ...r, share: r.share_of_traffic })));
  if (rows.length === 0) return platformSlots(preset, "pool empty");
  return Promise.all(rows.slice(0, dials.ai_max_tries).map(async (r) => {
    const p = await makeProvider({ kind: r.kind, apiKey: r.api_key, baseUrl: r.base_url, label: r.account_label, billing: "platform" });
    return { label: `${r.kind}/${r.model_id}`, model: p.chatModel(r.model_id), billing: p.billing, account: r.account_id };
  }));
}
