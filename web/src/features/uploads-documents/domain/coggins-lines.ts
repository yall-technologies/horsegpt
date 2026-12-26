import { cleanDate, formFromReading, type CogginsReading } from "./coggins-scan.ts";
import type { ReadField } from "./fields-from-read.ts";

// The lines only a Coggins has, named as the "coggins" row of horsegpt.format_profiles names them.
const LINES = [
  ["dates", "care.test_date", "Test date", "testDate"], ["care", "care.result", "Result", "result"],
  ["dates", "care.expires_on", "Good until", "expiresOn"], ["care", "care.lab", "Lab", "lab"],
  ["care", "care.accession_no", "Lab number", "accessionNo"], ["care", "care.vet_name", "Vet", "vetName"],
] as const;

/** One line for each, so the member sees what is on the paper and what still has to be typed. */
export function cogginsLines(reading: CogginsReading | null): ReadField[] {
  const form = formFromReading(reading);
  const printedEnd = cleanDate(reading?.expires_on);
  return LINES.map(([grp, field, label, key]): ReadField => {
    const value = form[key] || null;
    const quote = field === "care.expires_on" && value && !printedEnd ? "Not printed: 12 months after the test" : undefined;
    return { grp, field, label, value, unknown: !value, confidence: null, quote };
  });
}
