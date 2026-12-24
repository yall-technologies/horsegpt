type Fetch = typeof fetch;

/** Browsers refuse a keepalive request over 64 KB, so bigger ones (photos, long text) go out the normal way. */
export const KEEPALIVE_MAX = 60_000;

export function smallBody(body: unknown): boolean {
  if (typeof body === "string") return new TextEncoder().encode(body).length < KEEPALIVE_MAX;
  if (!(body instanceof FormData)) return false;
  let size = 0;
  for (const [k, v] of body.entries()) {
    if (typeof v !== "string") return false;
    size += new TextEncoder().encode(k + v).length;
  }
  return size * 2 < KEEPALIVE_MAX;
}

/** Wraps fetch so a save (a Next server action) finishes even when the member leaves, and says when one starts and ends. */
export function savingFetch(real: Fetch, onChange: (step: 1 | -1) => void): Fetch {
  return async (input, init) => {
    if (init?.method !== "POST" || !new Headers(init.headers).has("next-action")) return real(input, init);
    onChange(1);
    try {
      return await real(input, smallBody(init.body) ? { ...init, keepalive: true } : init);
    } finally {
      onChange(-1);
    }
  };
}
