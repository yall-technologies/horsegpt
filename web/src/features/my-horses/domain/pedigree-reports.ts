// Pedigree reports from the 3-generation tree (S05): ancestors that show up more than once (line breeding) and the
// female family (dam, granddam, great-granddam). Paths are S/D strings ("DS" = dam's sire). No imports (unit tested).
export type Named = [path: string, name: string | null | undefined];

const fold = (s: string) => s.trim().toUpperCase().replace(/\s+/g, " ");

export function commonAncestors(rows: Named[]): { name: string; paths: string[] }[] {
  const by = new Map<string, { name: string; paths: string[] }>();
  for (const [path, name] of rows) {
    if (!name || fold(name) === "UNKNOWN") continue;
    const k = fold(name);
    const hit = by.get(k) ?? { name: name.trim(), paths: [] };
    hit.paths.push(path);
    by.set(k, hit);
  }
  return [...by.values()].filter((v) => v.paths.length > 1).map((v) => ({ ...v, paths: v.paths.sort() }));
}

export function femaleFamily(rows: Named[]): string[] {
  const m = new Map(rows);
  return ["D", "DD", "DDD"].map((p) => m.get(p)).filter((n): n is string => Boolean(n && fold(n) !== "UNKNOWN"));
}
