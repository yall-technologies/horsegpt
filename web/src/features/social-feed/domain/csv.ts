export type Contact = { name: string; phone: string | null; email: string | null; since: string; texts: boolean; emails: boolean };
const RISKY = /^[=+\-@\t\r]/;
const PHONE = /^\+?\d+$/;

// A name typed as a formula must not run when the file is opened in a spreadsheet.
function cell(v: string): string {
  const safe = RISKY.test(v) && !PHONE.test(v) ? `'${v}` : v;
  return `"${safe.replaceAll('"', '""')}"`;
}

const yes = (v: boolean) => (v ? "Yes" : "No");

export function contactsCsv(rows: Contact[]): string {
  const lines = rows.map((r) => [r.name, r.phone ? `+${r.phone.replace(/^\+/, "")}` : "", r.email ?? "", r.since.slice(0, "2026-01-01".length), yes(r.texts), yes(r.emails)].map(cell).join(","));
  return ["Name,Phone,Email,Shared on,Said yes to texts,Said yes to emails", ...lines].join("\r\n");
}
