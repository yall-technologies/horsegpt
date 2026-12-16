// The kinds of file a member can add on a horse's Files tab (codes are horsegpt.record_types).
export const HORSE_FILE_KINDS: [string, string][] = [
  ["registration_certificate", "Registration papers"], ["earnings_report", "Equi-Stat or earnings record"], ["coggins", "Coggins"],
  ["health_certificate", "Health certificate"], ["vaccine_record", "Shots"], ["vet_record", "Vet record or X-ray"],
  ["show_record", "Show or race record"], ["bill_of_sale", "Bill of sale"], ["dna_report", "DNA report"],
  ["breeding_certificate", "Breeding certificate"], ["horse_photo", "Photo"], ["other", "Something else"],
];
export const fileKindLabel = (code: string | null | undefined) =>
  code ? HORSE_FILE_KINDS.find(([k]) => k === code)?.[1] ?? code.replace(/_/g, " ") : null;
