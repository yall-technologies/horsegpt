export type KeyTake = {
  outcome: "ok" | "invalid" | "unset" | "minute" | "day" | "missing" | "off" | "error";
  retry_after: number | null;
  meter_id: string | null;
  owner_user_id: string | null;
};

const UNAUTH = 401;
const TOO_MANY = 429;
const UNAVAIL = 503;
const BEARER = /^bearer\s+/i;

const REFUSALS: Partial<Record<KeyTake["outcome"], { error: string; status: number }>> = {
  missing: { error: "API key required.", status: UNAUTH },
  invalid: { error: "API key is missing or invalid.", status: UNAUTH },
  off: { error: "Public API is not switched on yet.", status: UNAVAIL },
  unset: { error: "Public API limits are not configured.", status: UNAVAIL },
  minute: { error: "Too many calls in a minute. Wait and send it again.", status: TOO_MANY },
  day: { error: "Daily API cap reached.", status: TOO_MANY },
};
const UNKNOWN = { error: "Public API metering unavailable.", status: UNAVAIL };

export function apiKeyOf(headers: Headers): string {
  const auth = headers.get("authorization") ?? "";
  return (BEARER.test(auth) ? auth.replace(BEARER, "") : (headers.get("x-api-key") ?? "")).trim();
}

/** What a refused partner call gets back. A limit always says how many seconds to wait. */
export function refusalFor(take: Partial<KeyTake>) {
  const refusal = (take.outcome && REFUSALS[take.outcome]) ?? UNKNOWN;
  const headers: Record<string, string> = take.retry_after ? { "Retry-After": String(take.retry_after) } : {};
  return { ...refusal, headers };
}
