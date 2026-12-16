// Shared (not per-person) lookups in the records database: the same answer for every member, so one copy is kept
// for 60 seconds instead of asking the database again for each person (load test, Dec 16: 25,000 people at once).
// Admin tools, decisions and claim/phone checks always ask fresh.
export const SHARED_TTL_SECONDS = 60;
const ALWAYS_FRESH = /admin|decide|queue|claim|phone_match|name_check/;

export function sharedFetchCache(fn: string): Pick<RequestInit, "cache"> & { next?: { revalidate: number } } {
  return ALWAYS_FRESH.test(fn) ? { cache: "no-store" } : { next: { revalidate: SHARED_TTL_SECONDS } };
}
