export const PUBLIC_CHAT_ROUTE = "/v1/chat";

export function meterOk(dailyUsed: number, cap: number, enabled: boolean): boolean {
  return enabled && dailyUsed < cap;
}

export function persistVerifiedFind(verified: boolean, sourceUrl: string) {
  if (!verified) return false;
  try {
    const parsed = new URL(sourceUrl);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}
