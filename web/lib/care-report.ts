// A horse's care report as plain rows and as CSV. Pure.
import { fieldSpec, fieldWords, isCareField } from "./care-fields.ts";
import { isYmd, longDate } from "./care-dates.ts";
import { csvLine } from "./expense-csv.ts";

export type ReportLine = {
  date: string; area: string; kind: string; title: string | null; details: Record<string, unknown>; provider: string | null;
  nextDue: string | null; expires: string | null; files: number;
  /** Where its photos and papers are kept, for a link that carries them. */
  filePaths?: string[];
};

const SKIP = new Set(["app_kind", "cost", "from_calendar", "scheduled_for", "vitals", "fileName", "filePath"]);
const LABEL: Record<string, string> = { temp_f: "Temp °F", pulse: "Pulse", resp: "Breaths", weight_lb: "Weight lb", bcs: "Body score", givenBy: "Given by", product: "Product",
  lot: "Lot", dose: "Dose", findings: "Findings", amount: "Amount", result: "Result", until: "Until", note: "Note" };

/** The details of a record as one line of words: "Product: West Nile; Lot: WN2231". */
export function detailWords(d: Record<string, unknown>): string {
  return Object.entries(d)
    .filter(([k, v]) => !SKIP.has(k) && v != null && v !== "" && (typeof v !== "object" || (Array.isArray(v) && isCareField(k) && v.length)))
    .map(([k, v]) => `${LABEL[k] ?? (isCareField(k) ? fieldSpec(k).label : k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()))}: ${Array.isArray(v) ? v.join(", ").replace(/_/g, " ") : isCareField(k) ? fieldWords(k, String(v)) : v}`).join("; ");
}

export function reportCsv(rows: ReportLine[]): string {
  const out = [csvLine(["Date", "Area", "Type", "Title", "Details", "Provider", "Next due", "Expires", "Files"])];
  for (const r of rows) out.push(csvLine([r.date, r.area, r.kind, r.title, detailWords(r.details), r.provider, r.nextDue, r.expires, r.files || ""]));
  return out.join("\r\n") + "\r\n";
}

/** Dates inside a line, written the way people read them: "Due 2027-12-19" is "Due Dec 19, 2027". The CSV keeps its own. */
export const plainDates = (line: string) => line.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (day) => isYmd(day) ? longDate(day) : day);
