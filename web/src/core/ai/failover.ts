export const BACKUP_BADGE = "Answered by backup model";

export const FAILOVER_ORDER = ["ollama", "gemini", "openai", "anthropic"] as const;

export function nextProvider(failed: string): string | null {
  const i = FAILOVER_ORDER.indexOf(failed as (typeof FAILOVER_ORDER)[number]);
  if (i < 0 || i === FAILOVER_ORDER.length - 1) return null;
  return FAILOVER_ORDER[i + 1] ?? null;
}
