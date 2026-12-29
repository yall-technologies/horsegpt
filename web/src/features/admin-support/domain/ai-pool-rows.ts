export type AccountState = "healthy" | "cooling down" | "no key" | "off";

/** Rows of the admin AI accounts pool (change file 20261219042400) as the AI accounts tab shows them. Never a key. */
export type AiPool = {
  accounts: { id: string; label: string; base_url: string; share_of_traffic: number; enabled: boolean; has_key: boolean; runs_on: "own" | "cloud"; failures: number; cooldown_until: string | null; last_error: string | null; state: AccountState }[];
  models: { id: string; account_id: string; model_id: string; source: "fetched" | "typed"; reads_images: boolean; enabled: boolean }[];
  presets: { slug: string; member_label: string; description: string; enabled: boolean; sort_order: number }[];
  links: { preset_slug: string; model_id: string; priority: number; timeout_ms: number | null }[];
};
