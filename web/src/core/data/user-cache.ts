import "server-only";

// Short-lived copies of small answers that every page asks for (side menu: unread count, plan label, vet-pro badge;
// shared lists like the news headlines). Kept in the server's memory for a few seconds so a busy member clicking
// around, or thousands of members reading the same headlines, don't each make the database answer again.
// Load test Dec 16: the database (Small compute) was the ceiling at ~21 pages/s; every page asked it 10+ questions.
// Never use this for permission checks, account status or anything that must be exact right after a change.
type Entry = { at: number; v: unknown };
const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX = 20_000;

export async function shortCached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  if (process.env.SHARED_CACHE_SECONDS === "0") return fn(); // copies off (click-through tests change data between pages)
  const now = Date.now();
  const hit = store.get(key);
  if (hit && now - hit.at < ttlMs) return hit.v as T;
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const p = fn()
    .then((v) => {
      if (store.size >= MAX) store.delete(store.keys().next().value as string); // drop the oldest
      store.set(key, { at: Date.now(), v });
      return v;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Forget a member's copies (call after a change they should see at once, e.g. reading notifications or a new plan). */
export function forgetCached(prefix: string) {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
