// Privacy filters shared by PostHog and Sentry. Pure functions so they can be unit-tested.
// Invite codes and auth codes are one-time secrets: they must never reach an outside service.

const SECRET_PATHS: [RegExp, string][] = [
  [/\/join\/[^/?#]+/g, "/join/[code]"],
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

const URL_KEYS = ["$current_url", "$pathname", "$referrer", "$initial_referrer", "$initial_current_url", "$prev_pageview_pathname"];

// Cleans one PostHog event's properties in place-safe way (returns a new object).
export function scrubEventProps<T extends Record<string, unknown>>(props: T): T {
  const out: Record<string, unknown> = { ...props };
  for (const k of URL_KEYS) if (typeof out[k] === "string") out[k] = scrubUrl(out[k] as string);
  return out as T;
}
