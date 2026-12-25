/** What the "Save as given" button sends for one dose. */
export type DoseInput = {
  eventId: string; originalAt: string; planId: string; doseNo: number; drug: string; dose: number | null; unit: string | null;
  givenBy: string; givenAt: string; note: string; takeFromStock: boolean; horseId: string;
};
