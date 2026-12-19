// Area alert kinds and the two-letter state field (shared by the admin form and its action; the database checks the same list).
export const ALERT_KINDS = ["weather", "fire", "disease", "theft", "road", "loose_horse", "other"] as const;
export const ALERT_LABEL: Record<(typeof ALERT_KINDS)[number], string> = {
  weather: "Weather", fire: "Fire", disease: "Horse disease", theft: "Theft", road: "Road", loose_horse: "Loose horse", other: "Other",
};
export const STATE_LEN = 2;
