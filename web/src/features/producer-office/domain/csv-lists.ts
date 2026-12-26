// The office spreadsheets. Text that a spreadsheet could run as a formula is defused; money stays a number.
import { csvLine, raw, type Raw } from "../../../../lib/expense-csv.ts";

const CENTS = 100;
export type CsvCell = string | number | Raw | null | undefined;
export const dollarsCell = (cents: number | string | null | undefined) => (cents == null ? "" : raw((Number(cents) / CENTS).toFixed(2)));
/** A whole file. It starts with a byte order mark so spreadsheet programs read accents right. */
export const csvFile = (head: string[], rows: CsvCell[][]) => `\uFEFF${[head, ...rows].map(csvLine).join("\r\n")}\r\n`;
