const SERVER_ERROR = 500;
const OUT_OF_CREDITS = 402;
// Not signed in, out of credits, not allowed, too many at once.
const ACCOUNT_TROUBLE: ReadonlySet<number> = new Set([401, OUT_OF_CREDITS, 403, 429]);
// What a doorway in front of our own computer answers when the computer behind it is off.
const BAD_GATEWAY = 502, UNAVAILABLE = 503, WEB_SERVER_DOWN = 521, TIMED_OUT_CONNECTING = 522, UNREACHABLE = 523, TUNNEL_DOWN = 530;
const NOBODY_HOME: ReadonlySet<number> = new Set([BAD_GATEWAY, UNAVAILABLE, WEB_SERVER_DOWN, TIMED_OUT_CONNECTING, UNREACHABLE, TUNNEL_DOWN]);

const statusOf = (e: unknown) => (e as { statusCode?: unknown } | null)?.statusCode;

/** The call never reached an AI: no connection, so no answer at all. A slow answer that ran out of time is not this. */
function noConnection(e: unknown): boolean {
  const { name, isRetryable } = (e ?? {}) as { name?: unknown; isRetryable?: unknown };
  return name === "AI_APICallError" && isRetryable === true && statusOf(e) === undefined;
}

/** True when no AI looked at what was sent: it couldn't be reached, or the account was turned away. */
export function neverLooked(e: unknown): boolean {
  const status = statusOf(e);
  return noConnection(e) || (typeof status === "number" && (ACCOUNT_TROUBLE.has(status) || NOBODY_HOME.has(status)));
}

/** True when an AI call failed because of the account or the service, not because of what was sent. */
export function serviceDown(e: unknown): boolean {
  const status = statusOf(e);
  return neverLooked(e) || (typeof status === "number" && status >= SERVER_ERROR);
}
