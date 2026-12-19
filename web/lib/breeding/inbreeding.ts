// Planned foal: common ancestors and Wright's coefficient of inbreeding (COI) from the two parents' pedigrees.
// Pure helpers. Pedigrees come in the registry's path form: "S" sire, "D" dam, "SD" sire's dam, and so on.
//
// Wright (1922): F_X = sum over every path pair through a common ancestor A of (1/2)^(n1 + n2 + 1) * (1 + F_A),
// where n1 and n2 are the generations from the sire and from the dam up to A, and the two paths share no horse
// but A. F_A comes from A's own pedigree when it is in the window (else 0). Horses are matched by registered name.

export type PedigreeEntry = { path: string; name: string | null | undefined };

export const normName = (s: string | null | undefined) =>
  String(s ?? "").toUpperCase().replace(/[^A-Z0-9 ]+/g, "").replace(/\s+/g, " ").trim();

type Parents = { sire: string | null; dam: string | null };

/** name -> parents, from the foal's own path map (foal = "", sire = "S", dam = "D", ...). */
export function buildGraph(foalPaths: Map<string, string>): Map<string, Parents> {
  const g = new Map<string, Parents>();
  for (const [path, name] of foalPaths) {
    if (!name) continue;
    const s = foalPaths.get(path + "S") ?? null;
    const d = foalPaths.get(path + "D") ?? null;
    const cur = g.get(name) ?? { sire: null, dam: null };
    g.set(name, { sire: cur.sire ?? s, dam: cur.dam ?? d });
  }
  return g;
}

/** The planned foal's paths: sire's pedigree under "S", dam's under "D". Up to maxGen generations from each parent. */
export function foalPaths(sireName: string, sirePed: PedigreeEntry[], damName: string, damPed: PedigreeEntry[], maxGen = 5): Map<string, string> {
  const m = new Map<string, string>();
  const put = (p: string, n: string | null | undefined) => { const v = normName(n); if (v) m.set(p, v); };
  put("S", sireName);
  put("D", damName);
  for (const e of sirePed) if (/^[SD]+$/.test(e.path) && e.path.length <= maxGen) put("S" + e.path, e.name);
  for (const e of damPed) if (/^[SD]+$/.test(e.path) && e.path.length <= maxGen) put("D" + e.path, e.name);
  // A gap in the records (a great-grandsire known, his son not): hold the place with an unknown horse,
  // so the ancestors behind it still count. "?" names never match anything.
  for (const p of [...m.keys()]) for (let i = 1; i < p.length; i++) if (!m.has(p.slice(0, i))) m.set(p.slice(0, i), `?${p.slice(0, i)}`);
  return m;
}

/** Every route from `start` up to each ancestor, as the list of horses on it (start first, ancestor last). */
function routes(g: Map<string, Parents>, start: string, limit = 12): Map<string, string[][]> {
  const out = new Map<string, string[][]>();
  const walk = (name: string, trail: string[]) => {
    const t = [...trail, name];
    const list = out.get(name) ?? [];
    list.push(t);
    out.set(name, list);
    if (t.length > limit) return;
    const p = g.get(name);
    if (p?.sire && !t.includes(p.sire)) walk(p.sire, t);
    if (p?.dam && !t.includes(p.dam)) walk(p.dam, t);
  };
  walk(start, []);
  return out;
}

export type Contribution = { ancestor: string; n1: number; n2: number; fA: number; value: number };

/** Wright's F for an individual with these parents, in graph g. */
export function coiOf(sire: string | null, dam: string | null, g: Map<string, Parents>, depth = 0, memo = new Map<string, number>()): { f: number; parts: Contribution[] } {
  if (!sire || !dam || depth > 8) return { f: 0, parts: [] };
  const a = routes(g, sire);
  const b = routes(g, dam);
  const parts: Contribution[] = [];
  for (const [anc, ra] of a) {
    const rb = b.get(anc);
    if (!rb) continue;
    let fA = memo.get(anc);
    if (fA === undefined) {
      const p = g.get(anc);
      fA = coiOf(p?.sire ?? null, p?.dam ?? null, g, depth + 1, memo).f;
      memo.set(anc, fA);
    }
    for (const x of ra) {
      for (const y of rb) {
        const sx = new Set(x.slice(0, -1));
        if (y.slice(0, -1).some((h) => sx.has(h))) continue; // the two paths may only meet at the ancestor
        const n1 = x.length - 1;
        const n2 = y.length - 1;
        parts.push({ ancestor: anc, n1, n2, fA, value: Math.pow(0.5, n1 + n2 + 1) * (1 + fA) });
      }
    }
  }
  return { f: parts.reduce((s, p) => s + p.value, 0), parts };
}

export type CommonAncestor = {
  name: string;
  sirePaths: string[];   // where it sits in the sire's pedigree ("S" = sire's sire...)
  damPaths: string[];
  share: number;         // its part of the COI
  closest: number;       // closest generation it appears in, counted from the parents (1 = a parent of one of them)
};

export type CrossAnalysis = { coi: number; common: CommonAncestor[]; generations: number; sireKnown: number; damKnown: number };

/** Inbreeding of the planned foal and the ancestors the two parents share. */
export function analyseCross(sireName: string, sirePed: PedigreeEntry[], damName: string, damPed: PedigreeEntry[], maxGen = 5): CrossAnalysis {
  const paths = foalPaths(sireName, sirePed, damName, damPed, maxGen);
  const g = buildGraph(paths);
  const s = normName(sireName);
  const d = normName(damName);
  const { f, parts } = coiOf(s, d, g);
  const where = new Map<string, { s: string[]; d: string[] }>();
  for (const [p, n] of paths) {
    if (n.startsWith("?")) continue;
    const w = where.get(n) ?? { s: [], d: [] };
    (p[0] === "S" ? w.s : w.d).push(p.slice(1));
    where.set(n, w);
  }
  const common: CommonAncestor[] = [];
  for (const [name, w] of where) {
    if (!w.s.length || !w.d.length) continue;
    const share = parts.filter((p) => p.ancestor === name).reduce((a, p) => a + p.value, 0);
    const all = [...w.s, ...w.d].map((p) => Math.max(p.length, 0));
    common.push({ name, sirePaths: w.s.sort(), damPaths: w.d.sort(), share, closest: Math.min(...all) });
  }
  // Ancestors only shared because a closer shared ancestor's parents are shared too still show, but sort by weight.
  common.sort((x, y) => y.share - x.share || x.closest - y.closest || x.name.localeCompare(y.name));
  const known = (ped: PedigreeEntry[]) => ped.filter((e) => /^[SD]+$/.test(e.path) && e.path.length <= maxGen && normName(e.name)).length;
  return { coi: f, common, generations: maxGen, sireKnown: known(sirePed), damKnown: known(damPed) };
}

export const pct = (f: number) => `${(Math.round(f * 10000) / 100).toFixed(2)}%`;

/** Plain-words note on the cross: outcross, line-breeding or close breeding, from the shared lines. Guidance only. */
export function nickNote(a: CrossAnalysis, sireName: string, damName: string): { headline: string; lines: string[] } {
  const lines: string[] = [];
  const top = a.common.filter((c) => c.share > 0 || c.closest <= a.generations);
  if (!top.length) {
    return {
      headline: "An outcross: no horse shows up on both sides",
      lines: [
        `${sireName} and ${damName} share no ancestors in the ${a.generations} generations on file, so the foal's inbreeding is 0% for this window.`,
        a.sireKnown + a.damKnown < 40 ? "Some ancestors are missing from the records, so a shared line further back can't be ruled out." : "Outcrosses tend to bring hybrid vigor; they mix two families rather than double one.",
      ],
    };
  }
  const names = top.slice(0, 3).map((c) => c.name);
  const level = a.coi >= 0.125 ? "close" : a.coi >= 0.0625 ? "strong" : a.coi >= 0.02 ? "moderate" : "light";
  const headline = level === "close" ? `Close breeding on ${names[0]}`
    : level === "strong" ? `Strong line-breeding on ${names[0]}`
    : `${level === "moderate" ? "Moderate" : "Light"} line-breeding on ${names.join(" and ")}`;
  for (const c of top.slice(0, 4)) {
    const gen = (p: string) => (p.length === 0 ? "the horse itself" : `generation ${p.length}`);
    lines.push(`${c.name} is on both sides: ${gen((c.sirePaths[0] ?? ""))} of ${sireName}'s pedigree and ${gen((c.damPaths[0] ?? ""))} of ${damName}'s${c.share > 0 ? `, adding ${pct(c.share)}` : ""}.`);
  }
  if (level === "close") lines.push("At 12.5% or more, the foal is as inbred as a half-brother and half-sister mating. Breeders usually avoid this; talk it over with your vet.");
  else if (level === "strong") lines.push("Many breeders treat 6.25% and up (a first-cousin mating) as the line to think hard about.");
  else lines.push("Breeders line-breed on proven horses on purpose; a few percent is common in performance pedigrees.");
  return { headline, lines };
}
