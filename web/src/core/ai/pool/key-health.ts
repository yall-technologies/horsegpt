import { keyVerdict, type KeyVerdict } from "./key-check.ts";

// Remembers which platform key just said it is out of credits or refused, so the next tries skip it for the cooldown
// (setting ai_account_cooldown_seconds). It comes back by itself. Kept in this server's memory; no key is stored.
const until = new Map<number, number>();
const MS = 1000;
const RESTS: ReadonlySet<string> = new Set<KeyVerdict>(["payment_due", "no_credits", "key_refused"]);

export function restKey(keyIndex: number, error: unknown, cooldownSeconds: number, now = Date.now()) {
  const why = keyVerdict(error);
  if (RESTS.has(why)) until.set(keyIndex, now + cooldownSeconds * MS);
}

/** True while this key rests and another key can answer. When every key rests, all of them are tried. */
export function keyRests(keyIndex: number, keyCount: number, now = Date.now()): boolean {
  const rests = (i: number) => (until.get(i) ?? 0) > now;
  return rests(keyIndex) && Array.from({ length: keyCount }, (_, i) => i).some((i) => !rests(i));
}
