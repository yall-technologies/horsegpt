// Privacy filters shared by PostHog and Sentry. Pure functions so they can be unit-tested.
// Invite codes and auth codes are one-time secrets: they must never reach an outside service.

const SECRET_PATHS: [RegExp, string][] = [
  [/\/join\/[^/?#]+/g, "/join/[code]"],
  [/\/claim\/[^/?#]+/g, "/claim/[code]"],
  [/\/invoice\/[^/?#]+/g, "/invoice/[code]"],
];
const SECRET_PARAMS = ["code", "token", "token_hash", "access_token", "refresh_token", "key", "email", "next"];

export function scrubUrl(raw: string): string {
  if (!raw) return raw;
  let s = raw;
  for (const [re, to] of SECRET_PATHS) s = s.replace(re, to);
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
