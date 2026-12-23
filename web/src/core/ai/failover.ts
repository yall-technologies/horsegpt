export const BACKUP_BADGE = "Answered by backup model";

export const FAILOVER_ORDER = ["ollama", "gemini", "openai", "anthropic"] as const;

export function providerOf(label: string): string {
  return label.split("/")[0] ?? label;
}

export function nextProvider(failed: string): string | null {
  const i = FAILOVER_ORDER.indexOf(failed as (typeof FAILOVER_ORDER)[number]);
  if (i < 0 || i === FAILOVER_ORDER.length - 1) return null;
  return FAILOVER_ORDER[i + 1] ?? null;
}

export function hasOtherProvider(allLabels: readonly string[], failedProvider: string | null): boolean {
  if (!failedProvider) return false;
  return allLabels.some((label) => providerOf(label) !== failedProvider);
}
