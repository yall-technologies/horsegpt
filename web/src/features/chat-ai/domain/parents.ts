type Ancestor = { path: string; ancestor_name: string | null };

/** Each horse in a pedigree with its own two parents, so nobody has to work out who "sire's dam's sire" belongs to. */
export function parentLines(name: string, rows: readonly Ancestor[]): string[] {
  const at = new Map(rows.map((r) => [r.path, r.ancestor_name]));
  return ["", ...at.keys()].flatMap((path) => {
    const horse = path ? at.get(path) : name;
    const sire = at.get(`${path}S`), dam = at.get(`${path}D`);
    if (!horse || (!sire && !dam)) return [];
    return [`${horse}: sire ${sire ?? "not in our records"}, dam ${dam ?? "not in our records"}`];
  });
}
