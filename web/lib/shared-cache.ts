// Shared (not per-person) lookups in the records database: the same answer for every member, so one copy is kept
// for 60 seconds instead of asking the database again for each person (load test, Dec 16: 25,000 people at once).
// Admin tools, decisions and claim/phone checks always ask fresh.
// SHARED_CACHE_SECONDS=0 turns the copy off (the click-through tests switch the records stand-in between answers
// and errors within seconds, so a kept copy would hide the error screen they check).
export const SHARED_TTL_SECONDS = 60;
function ttl(): number {
  const raw = process.env.SHARED_CACHE_SECONDS;
  const v = raw ? Number(raw) : NaN;
  return Number.isFinite(v) && v >= 0 ? v : SHARED_TTL_SECONDS;
}
const ALWAYS_FRESH = /admin|decide|queue|claim|phone_match|name_check/;

export function sharedFetchCache(fn: string): Pick<RequestInit, "cache"> & { next?: { revalidate: number } } {
  const seconds = ttl();
  return ALWAYS_FRESH.test(fn) || seconds === 0 ? { cache: "no-store" } : { next: { revalidate: seconds } };
}
