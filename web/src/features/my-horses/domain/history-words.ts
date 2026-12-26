import { SEXES, STATUSES, JOBS, wordFor } from "./horse-words.ts";

// horsegpt.horse_revisions in plain words: which field, what it was, what it became.
export type Revision = { id: number; field: string; old_value: string | null; new_value: string | null; source: string; changed_by: string | null; changed_at: string };
export type Change = { id: number; what: string; from: string | null; to: string | null; how: string };

const FIELD: Record<string, string> = {
  name: "Registered name", barn_name: "Barn name", species: "Animal", breed: "Breed", sex: "Sex", color: "Color", foal_year: "Year foaled", foaled_on: "Foaling date",
  sire: "Sire", dam: "Dam", markings: "Markings", registry_ref: "Registry record", lives_at_text: "Where it lives", jobs: "What it does", sale_status: "Status", visibility: "Who can see it",
};
// Changes with no words worth showing: only the fact that it happened.
const EVENT: Record<string, string> = {
  owner_id: "New owner", photo_path: "Main photo changed", hidden_at: "Hidden or shown again", farm_id: "Moved to another page", lives_at_profile_id: "Moved to another place", unnamed: "Name status changed",
};
const HOW: Record<string, string> = { registry: "from registry records", upload: "from an upload", web: "from a public record", producer: "from an event producer", admin: "by HorseGPT staff", transfer: "from a sale" };
const SEEN: Record<string, string> = { members: "Everyone allowed by your privacy choices", team: "Team", private: "Only you" };

const jobWords = (raw: string) => raw.replace(/[[\]{}"]/g, "").split(",").map((j) => wordFor(JOBS, j.trim())).filter(Boolean).join(", ");

function words(field: string, raw: string | null): string | null {
  if (!raw) return null;
  if (field === "sex") return wordFor(SEXES, raw);
  if (field === "sale_status") return wordFor(STATUSES, raw);
  if (field === "visibility") return SEEN[raw] ?? raw;
  return field === "jobs" ? jobWords(raw) || null : raw;
}

export function changeOf(r: Revision): Change {
  const how = HOW[r.source] ?? "";
  const event = EVENT[r.field];
  if (event) return { id: r.id, what: event, from: null, to: null, how };
  return { id: r.id, what: FIELD[r.field] ?? "Details", from: words(r.field, r.old_value), to: words(r.field, r.new_value), how };
}
