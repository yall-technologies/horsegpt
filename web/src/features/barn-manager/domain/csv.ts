import { csvCell } from "../../../../lib/barn-hours.ts";

export type Report = { columns: readonly string[]; rows: readonly (readonly (string | number)[])[]; total?: string };
/** A report as a spreadsheet file. No cell can run as a formula. */
export const toCsv = (r: Report) => `${[r.columns, ...r.rows].map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
