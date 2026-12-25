import type { CleanFact } from "./fact-terms";

// A horse the AI reads about on the web can become a horse record. These helpers pick the names worth asking about and
// tell when we already hold a horse by that name. The database decides the rest (horsegpt.svc_web_horse_save).

// Fields that tell one horse from another with the same name.
const HARD_FIELDS = new Set(["foaled", "foal_year", "birth_year", "year_of_birth", "date_of_birth", "sire", "dam", "registration", "registration_number", "registered_number"]);

const nameKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

// Horses one search gave a hard fact about, each name once.
export function webHorseNames(facts: Pick<CleanFact, "subject_kind" | "subject" | "field">[]): string[] {
  const names = new Map<string, string>();
  for (const f of facts) {
    const key = nameKey(f.subject);
    if (f.subject_kind === "horse" && key && HARD_FIELDS.has(f.field) && !names.has(key)) names.set(key, f.subject);
  }
  return [...names.values()];
}

// The whole name, not part of it: "Test Dash" is not "Test Dash Junior".
export const holdsName = (name: string, held: { name: string }[]) => held.some((h) => nameKey(h.name) === nameKey(name));
