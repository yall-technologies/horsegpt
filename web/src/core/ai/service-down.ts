const SERVER_ERROR = 500;
const OUT_OF_CREDITS = 402;
// Not signed in, out of credits, not allowed, too many at once.
const ACCOUNT_TROUBLE: ReadonlySet<number> = new Set([401, OUT_OF_CREDITS, 403, 429]);
// What a doorway in front of our own computer answers when the computer behind it is off.
const BAD_GATEWAY = 502, UNAVAILABLE = 503;
// The same, when it is certain that nothing was handed on.
const WEB_SERVER_DOWN = 521, TIMED_OUT_CONNECTING = 522, UNREACHABLE = 523, TUNNEL_DOWN = 530;
const NOBODY_HOME: ReadonlySet<number> = new Set([WEB_SERVER_DOWN, TIMED_OUT_CONNECTING, UNREACHABLE, TUNNEL_DOWN]);

const statusOf = (e: unknown) => (e as { statusCode?: unknown } | null)?.statusCode;

// The connection was never made, so nothing was sent.
const NOT_CONNECTED: ReadonlySet<string> = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH", "UND_ERR_CONNECT_TIMEOUT"]);
const CAUSES_DEEP = 5;

/** No answer at all: no connection, or one that dropped. A slow answer that ran out of time is not this. */
function noAnswer(e: unknown): boolean {
  const { name, isRetryable } = (e ?? {}) as { name?: unknown; isRetryable?: unknown };
  return name === "AI_APICallError" && isRetryable === true && statusOf(e) === undefined;
}

function neverConnected(e: unknown): boolean {
  let at: unknown = e;
  for (let i = 0; i < CAUSES_DEEP && at; i++) {
    const { code, cause } = at as { code?: unknown; cause?: unknown };
    if (typeof code === "string" && NOT_CONNECTED.has(code)) return true;
    at = cause;
  }
  return false;
}

/** The status of a doorway whose computer isn't there. For a question that asks for nothing, 502 and 503 say so too. */
export const nobodyHome = (status: number): boolean => NOBODY_HOME.has(status) || status === BAD_GATEWAY || status === UNAVAILABLE;

/** True only when it is certain that no AI looked at what was sent: it was never reached, or the account was turned away.
 *  A connection that dropped, a 502 or a 503 isn't certain: what was sent may be what knocked the AI over. */
export function neverLooked(e: unknown): boolean {
  const status = statusOf(e);
  return (noAnswer(e) && neverConnected(e)) || (typeof status === "number" && (ACCOUNT_TROUBLE.has(status) || NOBODY_HOME.has(status)));
}

/** True when an AI call failed because of the account or the service, not because of what was sent. */
export function serviceDown(e: unknown): boolean {
  const status = statusOf(e);
  return noAnswer(e) || neverLooked(e) || (typeof status === "number" && status >= SERVER_ERROR);
}
