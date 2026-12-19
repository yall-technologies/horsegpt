// CSV for follower exports. Cells that a spreadsheet would run as a formula (= + - @, tab, return) get a leading
// apostrophe so an exported name can never run code on the owner's computer. A phone number (+ and digits) stays as is.
const RISKY = /^[=+\-@\t\r]/;
const PHONE = /^\+\d+$/;

export function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  const safe = RISKY.test(s) && !PHONE.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(header: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
