import { cleanDate, formFromReading, type CogginsReading } from "./coggins-scan.ts";
import type { ReadField } from "./fields-from-read.ts";

// The lines only a Coggins has, named as the "coggins" row of horsegpt.format_profiles names them.
const LINES = [
  ["dates", "care.test_date", "Test date", "testDate"], ["care", "care.result", "Result", "result"],
  ["dates", "care.expires_on", "Good until", "expiresOn"], ["care", "care.lab", "Lab", "lab"],
  ["care", "care.accession_no", "Lab number", "accessionNo"], ["care", "care.vet_name", "Vet", "vetName"],
] as const;

/** On the label of a good-until date that was worked out, not read. */
export const WORKED_OUT = "12 months after the test";

/** One line for each, so the member sees what is on the paper and what still has to be typed. */
export function cogginsLines(reading: CogginsReading | null): ReadField[] {
  const form = formFromReading(reading);
  const printedEnd = cleanDate(reading?.expires_on);
  return LINES.map(([grp, field, label, key]): ReadField => {
    const value = form[key] || null;
    // Worked out, not read: the label says so, and no quote is made up for the paper.
    const workedOut = field === "care.expires_on" && value && !printedEnd;
    // A result that isn't plain stays open, and the member sees the paper's own words.
    const quote = field === "care.result" && !value ? reading?.result.trim() : "";
    return { grp, field, label: workedOut ? `${label} (${WORKED_OUT})` : label, value, unknown: !value, confidence: null, ...(quote ? { quote } : {}) };
  });
}
