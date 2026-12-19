// The Shares form's rows to change lines: each row has a kind, an id (members, pages, groups) or a name (a person not
// on HorseGPT), and a percent; with "joint, no split" every row is joint. Totals are checked again by the database.
export type FormLine = { kind: string; id: string; name: string; percent: string };
export type OutLine = { kind: "member" | "page" | "group" | "person"; id?: string; name?: string; percent?: number; joint?: boolean };
const KINDS = new Set(["member", "page", "group", "person"]);
const FULL = 100;

export function toLines(rows: FormLine[], joint: boolean): OutLine[] {
  return rows.filter((r) => KINDS.has(r.kind) && (r.id || r.name.trim())).map((r) => {
    const base: OutLine = r.kind === "person" ? { kind: "person", name: r.name.trim() } : { kind: r.kind as OutLine["kind"], id: r.id };
    return joint ? { ...base, joint: true } : { ...base, percent: Number(r.percent) };
  });
}

export function total(lines: OutLine[]): number {
  return Math.round(lines.reduce((n, l) => n + (l.percent ?? 0), 0) * FULL) / FULL;
}
