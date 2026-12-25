import "server-only";
import { supabaseService } from "@core/supabase/service";
import { platformKeys, platformPicks } from "./platform-default";

/** An AI account chat could use right now, with one model to try on it. */
export type AccountInUse = { ref: string; label: string; apiKey: string; baseUrl?: string; model: string };
type Row = { id: string; label: string; base_url: string; ai_models: { model_id: string; enabled: boolean }[] };

function platformAccounts(env = process.env): AccountInUse[] {
  const pick = platformPicks("fast", env, 1)[0];
  if (!pick) return [];
  return platformKeys(env).map((apiKey) => {
    const main = apiKey === env.OLLAMA_API_KEY;
    return { ref: main ? "main" : "backup", label: main ? "Main account" : "Backup account", apiKey, baseUrl: env.OLLAMA_BASE_URL, model: pick.model };
  });
}

/** Every account that is switched on, cooling ones too: Admin's own accounts, or the platform's keys while there are none, the same as chat. */
export async function accountsInUse(): Promise<AccountInUse[]> {
  const sb = supabaseService();
  if (!sb) return platformAccounts();
  const { data, error } = await sb.from("ai_accounts").select("id, label, base_url, ai_models(model_id, enabled)")
    .eq("enabled", true).eq("has_key", true).order("label");
  if (error) throw new Error(`ai accounts: ${error.message}`);
  const own = await Promise.all((data as Row[]).map((a) => ({ ...a, model: a.ai_models.find((m) => m.enabled)?.model_id ?? "" })).filter((a) => a.model).map(async (a) => {
    const key = await sb.rpc("ai_account_secret", { p_account: a.id });
    return { ref: a.id, label: a.label, apiKey: String(key.data ?? ""), baseUrl: a.base_url, model: a.model };
  }));
  return own.length ? own : platformAccounts();
}
