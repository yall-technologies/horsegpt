import type { ClaimField } from "../../../../lib/community-core.ts";

// Every fact that can lock: its box on the edit form, what a member calls it, and the claim that puts it right.
const FACTS: Record<string, { said: string; claim: ClaimField }> = {
  name: { said: "registered name", claim: "registered_name" }, foal_year: { said: "foaling date", claim: "foaled" }, foaled_on: { said: "foaling date", claim: "foaled" },
  breed: { said: "breed", claim: "breed" }, color: { said: "color", claim: "color" }, sex: { said: "sex", claim: "sex" },
  sire: { said: "sire", claim: "sire" }, dam: { said: "dam", claim: "dam" }, registry_ref: { said: "registry record", claim: "record" },
};

/** Which claims fit the locked boxes, once each. */
export const lockClaims = (locked: string[]): ClaimField[] => [...new Set(locked.flatMap((c) => FACTS[c]?.claim ?? []))];

/** The database's "locked" answer in plain words, or null when it said something else. */
export function lockedWords(message: string): string | null {
  const fact = /HG_LOCKED: (\w+)/.exec(message)?.[1];
  return fact ? `The ${FACTS[fact]?.said ?? "record"} is locked because this horse is tied to its registry record. Use "Ask for a fix" on the horse's Edit page.` : null;
}

/** What may still be saved: everything but the locked boxes that already say something. */
export const unlocked = <T extends Record<string, unknown>>(values: T, locked: string[]): Partial<T> =>
  Object.fromEntries(Object.entries(values).filter(([k]) => !locked.includes(k))) as Partial<T>;
