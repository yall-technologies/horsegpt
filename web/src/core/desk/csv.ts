// One spreadsheet file. A cell that starts like a formula gets a quote in front, so opening the file never runs anything.
const cell = (v: unknown): string => {
  const s = v == null ? "" : String(v), safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
export function csvText(heads: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return `\uFEFF${[heads, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}
export const csvFile = (name: string, body: string): Response =>
  new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name.replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}.csv"`, "cache-control": "no-store" } });
