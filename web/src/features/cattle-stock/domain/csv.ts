// A CSV file a spreadsheet opens safely: every cell quoted, and typed words never run as a formula.
export type CsvCell = string | number | null | undefined;
export function csvCell(value: CsvCell): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}
export const toCsv = (rows: CsvCell[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
