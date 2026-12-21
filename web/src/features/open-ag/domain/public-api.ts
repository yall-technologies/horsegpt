export const PUBLIC_CHAT_ROUTE = "/v1/chat";

export function meterOk(dailyUsed: number, cap: number, enabled: boolean): boolean {
  return enabled && dailyUsed < cap;
}

export function connectionJoin(code: string, circles: readonly { connection_code: string; status: string }[]) {
  return circles.find((c) => c.connection_code === code && c.status === "active") ?? null;
}

export function persistVerifiedFind(verified: boolean, sourceUrl: string) {
  return verified && sourceUrl.startsWith("https://");
}
