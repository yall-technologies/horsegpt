// Dev-only fake AI accounts pool for the pretend-server click-through tests (stand-in data, never counts as built).
// The real pool (change file 20261219042400) keeps keys in Vault; here one fake account points every preset at the
// fake AI in scripts/mock-services.mjs. The app lets that local address through only under `next dev` with
// MOCK_AI_BASE_URL set to the same address (src/core/net/dev-mock-endpoint.ts).
// Web search gets no account, so it never reaches the real ollama.com from a test.
const BASE = process.env.MOCK_AI_BASE_URL ?? `http://127.0.0.1:${process.env.MOCK_SERVICES_PORT ?? 4010}/v1`;
const ACCOUNT = "00000000-0000-4000-8000-00000000a1a1";
const PRESETS = ["fast", "tools", "deep", "vision"];
export const reports = [];
// Our own computer, so the click tests run with cloud AI off, the way the app starts.
export const mockAccounts = [{ id: ACCOUNT, label: "Pretend AI", kind: "ollama", base_url: BASE, share_of_traffic: 100, enabled: true, has_key: true, runs_on: "own", failures: 0, cooldown_until: null, last_error: null }];

// The address and model count as ours only because the settings name them, the same as live.
export const mockOwn = { ai_own_hosts: new URL(BASE).hostname, ai_own_models: "mock" };

const row = (preset) => ({
  account_id: ACCOUNT, account_label: "Pretend AI", kind: "ollama", base_url: BASE, share_of_traffic: 100,
  model_id: "mock", reads_images: preset === "vision", priority: 1, api_key: "mock-key",
});

/** Answers the pool functions; undefined for anything else. */
export function rpcAiPool(name, body) {
  switch (name) {
    case "ai_pool_waits": return PRESETS.includes(body.p_preset) ? [{ ...row(body.p_preset), timeout_ms: null }] : [];
    case "ai_search_accounts": return [];
    case "ai_account_report": reports.push({ account: body.p_account, ok: body.p_ok, error: body.p_error ?? null }); return null;
    case "ai_account_secret": return body.p_account === ACCOUNT ? "mock-key" : null;
    default: return undefined;
  }
}
