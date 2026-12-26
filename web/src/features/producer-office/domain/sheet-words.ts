// Plain words for a results sheet, and the problem rows as a spreadsheet file.
export const SHEET_STATE: Record<string, string> = {
  uploaded: "Not published yet", confirmed: "Signed, not published yet", published: "Published",
  revoked: "Taken back", rejected: "Turned down",
};
export const sheetState = (status: string) => SHEET_STATE[status] ?? "Closed";

export type SheetRow = {
  row_no: number; class_name: string | null; division: string | null; place: number | null; back_number: string | null;
  rider_name: string | null; horse_name: string | null; time_text: string | null; no_time_code: string | null;
  money_cents: number | string | null; issues: string[] | null; match_status: string;
};
export type DivisionCheck = { row_no: number; stated_division: string | null; computed_division: string | null; differs: boolean };

export const isFlagged = (r: Pick<SheetRow, "issues" | "match_status">) => (r.issues?.length ?? 0) > 0 || r.match_status === "needs_review";

/** What is wrong with a row, one sentence each. */
export function rowProblems(r: SheetRow, check?: DivisionCheck): string[] {
  const out = [...(r.issues ?? [])];
  if (r.match_status === "needs_review") out.push("Check who this row belongs to.");
  if (check?.differs) out.push(`The sheet says ${check.stated_division}. The times say ${check.computed_division}.`);
  return out;
}

// A cell that starts like a formula gets a quote mark first, so a spreadsheet never runs it.
function cell(v: unknown): string {
  const s = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function problemsCsv(rows: SheetRow[], checks: DivisionCheck[] = []): string {
  const by = new Map(checks.map((c) => [c.row_no, c]));
  const head = ["Line", "Class", "Division", "Place", "Back number", "Rider", "Horse", "Time", "Problem"];
  const body = rows.flatMap((r) => {
    const problems = rowProblems(r, by.get(r.row_no));
    if (!problems.length) return [];
    return [[r.row_no, r.class_name, r.division, r.place, r.back_number, r.rider_name, r.horse_name, r.time_text ?? r.no_time_code, problems.join(" ")]];
  });
  return [head, ...body].map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}
