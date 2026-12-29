// Privacy filters shared by PostHog and Sentry. Pure functions so they can be unit-tested.
// Codes in our links work like keys: they must never reach an outside service.

// Pages whose address ends in a code. Also found inside another address, where "/" is written %2F. A route's own name
// ("/join/[code]") is left as it is.
const SECRET_PATHS = /(\/|%2F)(join|claim|card|tag|care-share|calendar-feed)\1(?!\[\w+\]|%5B\w+%5D)[^/?#&\s"'`<>]+/gi;
const SECRET_PARAMS = ["code", "token", "token_hash", "access_token", "refresh_token", "key", "email", "phone", "next"];
const PARAMS_IN_TEXT = new RegExp(`(^|[?&#]|%3F|%26)(${SECRET_PARAMS.join("|")})(=|%3D)[^&#\\s"'\`<>]+`, "gi");

const scrubPaths = (s: string) => s.replace(SECRET_PATHS, "$1$2$1[code]");

/** Cleans every address inside a piece of text (an error message, for example). The rest of the text stays the same. */
export const scrubText = (text: string): string => scrubPaths(text).replace(PARAMS_IN_TEXT, "$1$2$3[removed]");

export function scrubUrl(raw: string): string {
  if (!raw) return raw;
  const s = scrubPaths(raw);
  try {
    const u = new URL(s, "http://horsegpt.local");
    for (const p of SECRET_PARAMS) if (u.searchParams.has(p)) u.searchParams.set(p, "[removed]");
    u.hash = u.hash.includes("access_token") ? "#[removed]" : u.hash;
    const out = u.toString();
    return raw.startsWith("http") ? out : out.replace("http://horsegpt.local", "");
  } catch {
    return s;
  }
}

const ADDRESS = /^(https?:\/\/|\/)/;

// Cleans one PostHog event's properties (returns a new object). Every value that is an address is cleaned, whatever its
// name, because PostHog keeps adding places it repeats one (the first page of a visit, for example).
export function scrubEventProps<T extends Record<string, unknown>>(props: T): T {
  return Object.fromEntries(Object.entries(props).map(([k, v]) => [k, typeof v === "string" && ADDRESS.test(v) ? scrubUrl(v) : v])) as T;
}
