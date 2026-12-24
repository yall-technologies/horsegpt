// Pure helpers for the horse and people pages (no server-only imports, so unit tests can load this file).

export type EntityTab = "all" | "horse" | "stallion" | "mare" | "person";
export const ENTITY_TABS: { key: EntityTab; label: string }[] = [
  { key: "all", label: "All" }, { key: "horse", label: "Horses" }, { key: "stallion", label: "Stallions" },
  { key: "mare", label: "Mares" }, { key: "person", label: "People" },
];
export const tabOf = (s: string | undefined): EntityTab => ENTITY_TABS.find((t) => t.key === s)?.key ?? "all";
/** p_kind for horsegpt_entity_search: null means every kind. */
export const kindFilter = (t: EntityTab): string | null => (t === "all" ? null : t);

export const entityHref = (kind: string, slug: string) => `${kind === "person" ? "/person" : "/horse"}/${encodeURIComponent(slug)}`;
export const isSlug = (s: string | undefined): s is string => !!s && /^[0-9a-f]{12}$/i.test(s);

export const normName = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
/** Hits whose whole name equals the name we know (case and punctuation ignored). */
export function exactMatches<T extends { name: string }>(hits: T[], name: string): T[] {
  const n = normName(name);
  return n ? hits.filter((h) => normName(h.name) === n) : [];
}

export type Sources = { barrel?: string[]; equine?: string[]; prca?: string[]; roping?: string[]; allbreed?: string[] };
export type ResultRef = { src: "barrel" | "equine" | "prca"; ref: string };
/** The refs the existing results function can answer for, in a stable order, capped so a page stays fast. */
export function resultRefs(sources: unknown, allowed: ResultRef["src"][] = ["barrel", "equine", "prca"], cap = 8): ResultRef[] {
  const s = (sources && typeof sources === "object" ? sources : {}) as Record<string, unknown>;
  const out: ResultRef[] = [];
  for (const src of allowed) {
    const v = s[src];
    if (!Array.isArray(v)) continue;
    for (const r of v) if (typeof r === "string" && r.trim()) out.push({ src, ref: r.trim() });
  }
  return out.slice(0, cap);
}

/** Which name or number a list of results was published under. Null when one plain title is clear enough. */
export function listedUnder(r: ResultRef, refs: ResultRef[], names: string[]): string | null {
  const several = refs.filter((x) => x.src === r.src).length > 1;
  if (r.src !== "barrel") return several ? `#${r.ref}` : null; // these sources know people by number
  if (!several && names.length < 2) return null;
  return names.find((n) => normName(n) === normName(r.ref)) ?? r.ref.replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());
}

export const ROLE_LABEL: Record<string, string> = {
  rider: "Rider", roper: "Roper", breeder: "Breeder", owner: "Owner", stallion_owner: "Stallion owner",
};
export const roleLabel = (r: string) => ROLE_LABEL[r] ?? r.replace(/_/g, " ").replace(/^./, (m) => m.toUpperCase());
export const rolesLine = (roles: string[] | null | undefined) => [...new Set(roles ?? [])].map(roleLabel).join(", ");

export const SEX_LABEL: Record<string, string> = { S: "Stallion", M: "Mare", G: "Gelding", F: "Filly", C: "Colt", H: "Stallion" };
export const sexLabel = (s: string | null | undefined) => (s ? SEX_LABEL[s.trim().toUpperCase()] ?? s : null);

export function groupBy<T>(rows: T[], key: (r: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return [...m];
}

/** Sum of money lines, ignoring blanks; null when nothing had money. */
export function sumMoney(lines: { money: number | null }[]): number | null {
  const m = lines.filter((l) => l.money != null);
  return m.length ? m.reduce((a, l) => a + (l.money ?? 0), 0) : null;
}
