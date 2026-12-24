import { csvCell } from "./csv-cell.ts";

const CENTS = 100;
const MONEY_PLACES = 2;
const HEAD = ["Tax year", "Form", "Box 1 nonemployee compensation", "Recipient legal name", "Tax ID last 4", "Member number", "Member name", "What is missing"];
const NOTE: Record<string, string> = {
  ready: "Full tax ID and mailing address: HorseGPT keeps only the last 4 digits",
  foreign: "Nothing on this form: a W-8 is on file, ask the accountant",
  rejected: "The tax form was rejected: ask the member for a new one",
  missing: "No W-9 on file: ask the member for one",
};

export type TaxLine = { tax_year: number; member_no: number | null; member_name: string | null; legal_name: string | null; tin_last4: string | null; paid_cents: number; form_state: string };

/** The year's 1099-NEC lines as a CSV for the accountant. A line only says 1099-NEC when a W-9 is on file. */
export function taxFile(lines: TaxLine[]): string {
  const rows = lines.map((l) => [
    l.tax_year, l.form_state === "ready" ? "1099-NEC" : "Hold", (l.paid_cents / CENTS).toFixed(MONEY_PLACES),
    l.legal_name, l.tin_last4, l.member_no, l.member_name, NOTE[l.form_state] ?? "Check this member's tax form",
  ]);
  return [HEAD, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
