// What a listed business does (profiles.service_kind). Plain words, used by the directory and the listing form.
export const SERVICE_KINDS: [string, string][] = [
  ["vet", "Vet"],
  ["farrier", "Farrier"],
  ["dentist", "Equine dentist"],
  ["chiropractor", "Chiropractor"],
  ["therapist", "Massage or therapy"],
  ["trainer", "Trainer"],
  ["boarding_barn", "Boarding barn"],
  ["hauler", "Hauler"],
  ["feed_store", "Feed store"],
  ["tack_store", "Tack store"],
  ["breeding_station", "Breeding station"],
  ["insurance", "Insurance"],
  ["other", "Other horse business"],
];
export const SERVICE_LABEL: Record<string, string> = Object.fromEntries(SERVICE_KINDS);
export const isServiceKind = (k: unknown): k is string => typeof k === "string" && Object.hasOwn(SERVICE_LABEL, k);
export const LISTABLE_PAGE_KINDS = ["business", "trainer", "farm", "organization"];
