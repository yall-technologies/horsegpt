import { groupOf, mergeFoals, type Foal, type Group, type ProgenyLike } from "./cross-record.ts";

export type DisciplineLine = Group & { discipline: string };
export type ProgenyValue = { total: Group; disciplines: DisciplineLine[]; foals: Foal[] };

/** A stallion's foals added up, over all and by discipline. Averages are per foal that earned. */
export function progenyValue(rows: ProgenyLike[]): ProgenyValue {
  const foals = mergeFoals(rows);
  const names = [...new Set(foals.flatMap((f) => f.disciplines.map((d) => d.discipline)))];
  const disciplines = names.map((discipline) => ({
    discipline,
    ...groupOf(mergeFoals(rows.filter((r) => (r.discipline ?? "Other") === discipline))),
  })).sort((a, b) => b.earned - a.earned || b.foals - a.foals || a.discipline.localeCompare(b.discipline));
  return { total: groupOf(foals), disciplines, foals };
}

/** Each program once, with the years he is listed for it, newest first. */
export function programYears(rows: { program: string; year: string }[]): { program: string; years: string[] }[] {
  const out = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.program) continue;
    const set = out.get(r.program) ?? new Set<string>();
    if (r.year) set.add(r.year);
    out.set(r.program, set);
  }
  return [...out].map(([program, years]) => ({ program, years: [...years].sort((a, b) => b.localeCompare(a)) })).sort((a, b) => a.program.localeCompare(b.program));
}

export const soldYears = <S extends { year: number; sold: number | null }>(rows: S[]): S[] =>
  rows.filter((r) => r.year && (r.sold ?? 0) > 0).sort((a, b) => b.year - a.year);
