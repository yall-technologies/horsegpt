const SERVER_ERROR = 500;
const OUT_OF_CREDITS = 402;
// Not signed in, out of credits, not allowed, too many at once.
const ACCOUNT_TROUBLE: ReadonlySet<number> = new Set([401, OUT_OF_CREDITS, 403, 429]);

/** True when an AI call failed because of the account or the service, not because of what was sent. */
export function serviceDown(e: unknown): boolean {
  const status = (e as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === "number" && (status >= SERVER_ERROR || ACCOUNT_TROUBLE.has(status));
}
