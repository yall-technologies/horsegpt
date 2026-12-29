import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { AccountState, AiPool } from "../domain/ai-pool-rows";

type Acct = Omit<AiPool["accounts"][number], "state">;
function stateOf(a: Acct, now: number): AccountState {
  if (!a.enabled) return "off";
  if (!a.has_key) return "no key";
  return a.cooldown_until && Date.parse(a.cooldown_until) > now ? "cooling down" : "healthy";
}

/** The whole AI accounts pool for the admin tab. Admins only (row rules); keys are never selectable. */
export async function listAiPool(): Promise<{ pool: AiPool; error: string | null }> {
  const sb = (await supabaseServer()).schema("horsegpt");
  const [a, m, p, l] = await Promise.all([
    sb.from("ai_accounts").select("id, label, base_url, share_of_traffic, enabled, has_key, runs_on, failures, cooldown_until, last_error").order("label"),
    sb.from("ai_models").select("id, account_id, model_id, source, reads_images, enabled").order("model_id"),
    sb.from("ai_presets").select("slug, member_label, description, enabled, sort_order").order("sort_order"),
    sb.from("ai_preset_models").select("preset_slug, model_id, priority, timeout_ms").order("priority"),
  ]);
  const empty: AiPool = { accounts: [], models: [], presets: [], links: [] };
  const err = a.error ?? m.error ?? p.error ?? l.error;
  if (err) return { pool: empty, error: err.code === "42P01" ? "The AI accounts change file isn't applied yet." : "AI accounts couldn't load." };
  const now = Date.now();
  return { pool: { accounts: ((a.data ?? []) as Acct[]).map((x) => ({ ...x, state: stateOf(x, now) })), models: m.data ?? [], presets: p.data ?? [], links: l.data ?? [] } as AiPool, error: null };
}
