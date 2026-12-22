import { CSV } from "../config/limits.ts";

const ALIASES: Record<string, string> = {
  name: "registered_name",
  registered: "registered_name",
  barn: "barn_name",
  barn_name: "barn_name",
  sire: "sire",
  dam: "dam",
  foaled: "foal_date",
  foal_date: "foal_date",
  owner: "owner",
};

export function matchCsvColumns(headers: string[]): { source: string; target: string }[] {
  return headers.slice(0, CSV.maxCols).map((source) => {
    const key = source.trim().toLowerCase().replace(/\s+/g, "_");
    return { source, target: ALIASES[key] ?? key };
  });
}

export function farmExportRows(rows: Record<string, string>[]): string {
  if (rows.length === 0) return "registered_name,barn_name,sire,dam\n";
  const cols = Object.keys(rows[0] ?? {});
  const lines = [cols.join(",")];
  for (const row of rows) lines.push(cols.map((c) => row[c] ?? "").join(","));
  return `${lines.join("\n")}\n`;
}
