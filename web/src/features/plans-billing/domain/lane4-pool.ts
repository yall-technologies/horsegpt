// Vercel DB pool law: Supavisor transaction pooling on port 6543, never session port 5432.
export const SUPAVISOR_TX_PORT = "6543";
export const SESSION_POOL_PORT = "5432";
const BARE_5000 = 5000;
export const PUBLIC_RPC_TIMEOUT_MS = BARE_5000;

export function poolUrlOk(url: string | undefined): boolean {
  if (!url) return false;
  if (url.includes(`:${SESSION_POOL_PORT}`)) return false;
  return url.includes(`:${SUPAVISOR_TX_PORT}`);
}

export function publicReadTimeoutMs(ruleMs: number | null): number {
  return ruleMs && ruleMs > 0 ? ruleMs : PUBLIC_RPC_TIMEOUT_MS;
}
