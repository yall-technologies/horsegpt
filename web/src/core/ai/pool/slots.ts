import "server-only";
import { supabaseService } from "@core/supabase/service";
import { liveNumbers } from "@core/policy/live";
import { makeProvider, type BillingSource, type ChatModel } from "../port";
import { orderPool } from "./order";

// The models to try for one preset, best first, read from the admin pool (horsegpt.ai_pool). Keys come from Vault
// through the service role only. Healthy accounts only: the circuit breaker keeps cooling ones out.
export type Slot = { label: string; model: ChatModel; billing: BillingSource; account: string };
type Row = { account_id: string; account_label: string; kind: "ollama"; base_url: string; share_of_traffic: number; model_id: string; priority: number; api_key: string };

export class NoModelAvailable extends Error {}

export async function poolSlots(preset: string): Promise<Slot[]> {
  const sb = supabaseService();
  if (!sb) throw new NoModelAvailable("AI pool: no server key");
  const [{ data, error }, dials] = await Promise.all([
    sb.rpc("ai_pool", { p_preset: preset }),
    liveNumbers(["ai_max_tries"] as const),
  ]);
  if (error) throw new NoModelAvailable(`AI pool: ${error.message}`);
  const rows = orderPool(((data ?? []) as Row[]).map((r) => ({ ...r, share: r.share_of_traffic })));
  if (rows.length === 0) throw new NoModelAvailable(`No healthy AI account serves "${preset}". Check Admin > AI accounts.`);
  return Promise.all(rows.slice(0, dials.ai_max_tries).map(async (r) => {
    const p = await makeProvider({ kind: r.kind, apiKey: r.api_key, baseUrl: r.base_url, label: r.account_label, billing: "platform" });
    return { label: `${r.kind}/${r.model_id}`, model: p.chatModel(r.model_id), billing: p.billing, account: r.account_id };
  }));
}
