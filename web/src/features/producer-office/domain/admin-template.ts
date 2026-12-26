// A class list (template) as rows an admin types, checked and shaped for event_template_save. No imports: tests load this.
export type TemplateClass = {
  name: string; kind: string; discipline?: string; division_count?: number; d_split?: number; rule?: string;
  team_event?: boolean; min_age?: number; max_age?: number;
};
type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };
export const CLASS_FIELDS = ["name", "kind", "discipline", "division_count", "d_split", "rule", "min_age", "max_age", "team_event"] as const;
const MAX_DIVISIONS = 6;
const OLDEST = 120;
const SPLIT = { min: 0.01, max: 60 } as const;

const bad = (error: string) => ({ ok: false as const, error });

/** Rows with no class name are left out: that is how a class is removed. */
export function classesFromRows(count: number, typed: (row: number, field: (typeof CLASS_FIELDS)[number]) => string): Parsed<TemplateClass[]> {
  const out: TemplateClass[] = [];
  for (let i = 0; i < count; i++) {
    const name = typed(i, "name");
    if (!name) continue;
    const row: TemplateClass = { name, kind: typed(i, "kind") || "open" };
    const discipline = typed(i, "discipline");
    if (discipline) row.discipline = discipline;
    for (const [field, label, min, max, whole] of [
      ["division_count", "divisions", 1, MAX_DIVISIONS, true], ["d_split", "split in seconds", SPLIT.min, SPLIT.max, false],
      ["min_age", "youngest age", 1, OLDEST, true], ["max_age", "oldest age", 1, OLDEST, true],
    ] as const) {
      const raw = typed(i, field);
      if (!raw) continue;
      const value = Number(raw);
      if (!(value >= min && value <= max) || (whole && !Number.isInteger(value))) return bad(`${name}: check the ${label}.`);
      row[field] = value;
    }
    const rule = typed(i, "rule");
    if (rule) row.rule = rule;
    if (typed(i, "team_event") === "on") row.team_event = true;
    out.push(row);
  }
  return out.length ? { ok: true, value: out } : bad("Add at least one class with a name.");
}
