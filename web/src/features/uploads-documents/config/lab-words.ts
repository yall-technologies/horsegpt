// The word key for each line only a lab paper has, so its label is shown in the member's language.
const LAB_KEYS = {
  "care.test_date": "lab.testDate", "care.result": "lab.result", "care.expires_on": "lab.goodUntil",
  "care.lab": "lab.lab", "care.accession_no": "lab.number", "care.vet_name": "lab.vet",
} as const;
type LabField = keyof typeof LAB_KEYS;

export const labKey = (field: string): (typeof LAB_KEYS)[LabField] | null => (field in LAB_KEYS ? LAB_KEYS[field as LabField] : null);
