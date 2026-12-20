// Turns one member entry into a training example for HorseGPT's AI, or nothing. Pure (no network, no database),
// unit-tested in tests/unit/scrub.test.mjs. Kinnon's rules (2026-12-16 03:19 and 03:38 UTC):
//   - Adults ("full"): private details stripped first.
//   - Teens 13-17 ("horse_only"): only horse and riding info (horse names, pedigree, breed, results, times, events,
//     care records), after removing the teen's name, user ID, phone, email, photos of people, location finer than
//     state, school and any free-text notes that could identify them. Never linked back to who entered it.
//   - Under 13, opted out, or teens while Kinnon's switch is off ("none"): nothing is used.
// The scope comes from horsegpt.ai_training_scope(user) (migration 20261217080000).

const BARE_20 = 20;
export type TrainingScope = "full" | "horse_only" | "none";
export type Entry = { kind: string; fields: Record<string, unknown> };
export type TrainingExample = { example_id: string; kind: string; fields: Record<string, string | number | boolean> };

/** Horse and riding fields a teen's entry may keep. Everything else is dropped. */
export const TEEN_ALLOWED = new Set([
  "horse_name", "registered_name", "barn_name_of_horse", "breed", "color", "sex", "foal_year", "registration_association",
  "sire", "dam", "dam_sire", "pedigree", "event_name", "event_date", "discipline", "class", "division", "go_round",
  "placing", "time", "score", "penalty", "earnings", "care_type", "care_date", "product", "dose", "next_due", "state",
]);

/** Fields never used for anyone, adult or teen. */
export const ALWAYS_DROP = new Set([
  "user_id", "member_no", "member_number", "account_id", "entered_by", "uploaded_by", "owner_id", "record_id", "id",
  "rider_name", "first_name", "last_name", "name", "owner_name", "trainer_name", "parent_name", "child_name",
  "phone", "email", "address", "street", "city", "zip", "postal_code", "latitude", "longitude", "gps", "exif",
  "photo", "photos", "photo_path", "people_photos", "school", "payment", "card", "ip", "device",
]);

/** Free-text fields: kept (cleaned) for adults, always dropped for teens. */
export const FREE_TEXT = new Set(["notes", "note", "comment", "description", "caption", "message"]);

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
const STREET = /\b\d{1,6}\s+(?:[A-Z][a-z]+\s){1,3}(?:St|Street|Rd|Road|Ave|Avenue|Ln|Lane|Dr|Drive|Hwy|Highway|Blvd|Ct|Way)\b\.?/g;

/** Removes emails, phone numbers and street addresses from text. */
export function cleanText(s: string): string {
  return s.replace(EMAIL, "[email removed]").replace(PHONE, "[phone removed]").replace(STREET, "[address removed]").trim();
}

function plain(v: unknown): string | number | boolean | null {
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "string") return v.trim() ? cleanText(v) : null;
  return null; // objects, arrays, files and photos are never carried over
}

/** A fresh id with no tie to the member, the record or the time it was entered. */
function freshId(): string {
  return globalThis.crypto.randomUUID();
}

export function scrubForTraining(entry: Entry, scope: TrainingScope): TrainingExample | null {
  if (scope === "none") return null;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, raw] of Object.entries(entry.fields)) {
    const key = k.toLowerCase();
    if (ALWAYS_DROP.has(key)) continue;
    if (scope === "horse_only") {
      if (!TEEN_ALLOWED.has(key)) continue; // includes free text, school, town, photos
    }
    const v = plain(raw);
    if (v === null) continue;
    out[key] = v;
  }
  // Location: state at most. A two-letter state code or a state name survives; anything longer is dropped.
  if (typeof out.state === "string" && out.state.length > BARE_20) delete out.state;
  if (Object.keys(out).length === 0) return null;
  return { example_id: freshId(), kind: entry.kind, fields: out };
}
