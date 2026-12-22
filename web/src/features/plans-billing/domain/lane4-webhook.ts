// Canonical Stripe webhook: Platform events and Connect connected-account events share one signed door.
export const CONNECT_EVENT_PREFIXES = ["account.", "capability.", "payout.", "transfer."] as const;

export function isConnectEvent(type: string, account: string | undefined): boolean {
  if (account) return true;
  return CONNECT_EVENT_PREFIXES.some((p) => type.startsWith(p));
}

export function webhookDedupeKey(provider: string, eventId: string): string {
  return `${provider}:${eventId}`;
}
