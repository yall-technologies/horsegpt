import { need } from "../src/core/data/need.ts";
// Foal color and genetics calculator. Pure logic (no app imports; unit-tested in tests/unit/genetics.test.mjs).
// Each parent is a choice per gene ("locus"): a tested pair of copies, or "not tested", which we turn into fair odds
// (as if half of all horses carried the gene). Genes are treated as passed on independently (Mendel); a few sit
// close together in real horses, which can shift the odds a little. Our own explanations; no copied tables.

export type LocusId = "E" | "A" | "Cr" | "D" | "G" | "TO" | "Rn" | "Z" | "Ch" | "Prl" | "O";
type Pair = [string, string];
type Dist = { g: Pair; p: number }[];

export type Locus = {
  id: LocusId; name: string; short: string; help: string;
  /** Choices shown to the member, in order. The first is the default for "not this gene". */
  options: { value: string; label: string }[];
};

// Allele symbols: dominant first. "n" means "no copy".
export const LOCI: Locus[] = [
  { id: "E", name: "Extension (red or black)", short: "Extension", help: "ee is red (chestnut/sorrel). E lets black pigment show.", options: [
    { value: "E?", label: "Black-based, not tested" }, { value: "EE", label: "EE (tested: two black)" }, { value: "Ee", label: "Ee (tested: carries red)" }, { value: "ee", label: "ee (red: chestnut/sorrel)" }, { value: "?", label: "Not known" }] },
  { id: "A", name: "Agouti (bay or black)", short: "Agouti", help: "Agouti keeps black to the legs, mane and tail (bay). aa on a black-based horse is black. Hidden on red horses.", options: [
    { value: "?", label: "Not known / not tested" }, { value: "A?", label: "Shows bay, not tested" }, { value: "AA", label: "AA (tested)" }, { value: "Aa", label: "Aa (tested)" }, { value: "aa", label: "aa (tested)" },
    { value: "At?", label: "Seal brown, not tested" }, { value: "AtAt", label: "At/At (tested)" }, { value: "Ata", label: "At/a (tested)" }, { value: "AAt", label: "A/At (tested)" }] },
  { id: "Cr", name: "Cream", short: "Cream", help: "One copy: palomino, buckskin, smoky black. Two copies: cremello, perlino, smoky cream.", options: [
    { value: "nn", label: "No cream" }, { value: "Crn", label: "One copy" }, { value: "CrCr", label: "Two copies" }, { value: "?", label: "Not tested" }] },
  { id: "D", name: "Dun", short: "Dun", help: "Dun lightens the body and adds a dorsal stripe (dun, red dun, grulla).", options: [
    { value: "nn", label: "No dun" }, { value: "D?", label: "Dun, not tested" }, { value: "Dn", label: "One copy (tested)" }, { value: "DD", label: "Two copies (tested)" }, { value: "?", label: "Not known" }] },
  { id: "G", name: "Gray", short: "Gray", help: "Gray horses are born a color and turn gray with age.", options: [
    { value: "nn", label: "Not gray" }, { value: "G?", label: "Gray, not tested" }, { value: "Gn", label: "One copy (tested)" }, { value: "GG", label: "Two copies (tested)" }] },
  { id: "TO", name: "Tobiano", short: "Tobiano", help: "White patches that cross the back; legs usually white.", options: [
    { value: "nn", label: "Not tobiano" }, { value: "TO?", label: "Tobiano, not tested" }, { value: "TOn", label: "One copy (tested)" }, { value: "TOTO", label: "Two copies (tested)" }] },
  { id: "Rn", name: "Roan", short: "Roan", help: "White hairs mixed through the body; head and legs stay dark.", options: [
    { value: "nn", label: "Not roan" }, { value: "Rn?", label: "Roan, not tested" }, { value: "Rnn", label: "One copy (tested)" }, { value: "RnRn", label: "Two copies (tested)" }] },
  { id: "Z", name: "Silver", short: "Silver", help: "Lightens black pigment, mostly mane and tail. Can hide on red horses.", options: [
    { value: "nn", label: "No silver" }, { value: "Zn", label: "One copy" }, { value: "ZZ", label: "Two copies" }, { value: "?", label: "Not tested (can hide on red)" }] },
  { id: "Ch", name: "Champagne", short: "Champagne", help: "Gold, amber or classic champagne: pinkish freckled skin, light eyes.", options: [
    { value: "nn", label: "No champagne" }, { value: "Ch?", label: "Champagne, not tested" }, { value: "Chn", label: "One copy (tested)" }, { value: "ChCh", label: "Two copies (tested)" }] },
  { id: "Prl", name: "Pearl", short: "Pearl", help: "Shows with two copies, or with one copy plus one cream.", options: [
    { value: "nn", label: "No pearl" }, { value: "Prln", label: "Carrier (one copy)" }, { value: "PrlPrl", label: "Two copies" }, { value: "?", label: "Not tested" }] },
  { id: "O", name: "Frame overo", short: "Frame", help: "Frame white patches. Two copies cause lethal white foal syndrome: test before breeding two frames.", options: [
    { value: "nn", label: "Not frame (tested or solid)" }, { value: "On", label: "Frame carrier (one copy)" }, { value: "?", label: "Not tested" }] },
];
export const LOCUS: Record<LocusId, Locus> = Object.fromEntries(LOCI.map((l) => [l.id, l])) as Record<LocusId, Locus>;

export type Parent = Record<LocusId, string>;
export const DEFAULT_PARENT: Parent = { E: "?", A: "?", Cr: "nn", D: "nn", G: "nn", TO: "nn", Rn: "nn", Z: "nn", Ch: "nn", Prl: "nn", O: "nn" };

const DOM: Record<LocusId, string> = { E: "E", A: "A", Cr: "Cr", D: "D", G: "G", TO: "TO", Rn: "Rn", Z: "Z", Ch: "Ch", Prl: "Prl", O: "O" };
const REC: Record<LocusId, string> = { E: "e", A: "a", Cr: "n", D: "n", G: "n", TO: "n", Rn: "n", Z: "n", Ch: "n", Prl: "n", O: "n" };
// Order alleles in a pair: A > At > a; dominant symbol before "n"/recessive.
const RANK: Record<string, number> = { E: 0, e: 1, A: 0, At: 1, a: 2, n: 9 };
const rank = (x: string) => RANK[x] ?? 0;
const sortPair = (p: Pair): Pair => (rank(p[0]) <= rank(p[1]) ? p : [p[1], p[0]]);

/** A choice ("Ee", "E?", "?") as odds over pairs of copies. */
export function choiceDist(id: LocusId, v: string): Dist {
  const D = DOM[id], r = REC[id];
  const hom: Pair = [D, D], het: Pair = [D, r], rec: Pair = [r, r];
  if (id === "A") {
    switch (v) {
      case "AA": return [{ g: ["A", "A"], p: 1 }];
      case "Aa": return [{ g: ["A", "a"], p: 1 }];
      case "aa": return [{ g: ["a", "a"], p: 1 }];
      case "AtAt": return [{ g: ["At", "At"], p: 1 }];
      case "Ata": return [{ g: ["At", "a"], p: 1 }];
      case "AAt": return [{ g: ["A", "At"], p: 1 }];
      case "A?": return [{ g: ["A", "A"], p: 1 / 3 }, { g: ["A", "a"], p: 2 / 3 }];
      case "At?": return [{ g: ["At", "At"], p: 1 / 3 }, { g: ["At", "a"], p: 2 / 3 }];
      default: return [{ g: ["A", "A"], p: 0.25 }, { g: ["A", "a"], p: 0.5 }, { g: ["a", "a"], p: 0.25 }];
    }
  }
  if (v === "?") return [{ g: hom, p: 0.25 }, { g: het, p: 0.5 }, { g: rec, p: 0.25 }];
  if (v.endsWith("?")) return [{ g: hom, p: 1 / 3 }, { g: het, p: 2 / 3 }];
  if (v === D + D) return [{ g: hom, p: 1 }];
  if (v === D + r) return [{ g: het, p: 1 }];
  return [{ g: rec, p: 1 }];
}

/** Odds of each pair in a foal of two parents at one gene. */
export function crossLocus(a: Dist, b: Dist): Dist {
  const out = new Map<string, { g: Pair; p: number }>();
  for (const x of a) for (const y of b) {
    for (const ax of x.g) for (const by of y.g) {
      const g = sortPair([ax, by]);
      const k = g.join("/");
      const cur = out.get(k) ?? { g, p: 0 };
      cur.p += x.p * y.p * 0.25;
      out.set(k, cur);
    }
  }
  return [...out.values()].filter((d) => d.p > 1e-12);
}

export type Genotype = Record<LocusId, Pair>;
const has = (p: Pair, a: string) => p[0] === a || p[1] === a;
const count = (p: Pair, a: string) => (p[0] === a ? 1 : 0) + (p[1] === a ? 1 : 0);

type Base = "chestnut" | "bay" | "black" | "seal brown";
function baseOf(g: Genotype): Base {
  if (!has(g.E, "E")) return "chestnut";
  if (has(g.A, "A")) return "bay";
  if (has(g.A, "At")) return "seal brown";
  return "black";
}

const CREAM1: Record<Base, string> = { chestnut: "palomino", bay: "buckskin", black: "smoky black", "seal brown": "brown buckskin" };
const CREAM2: Record<Base, string> = { chestnut: "cremello", bay: "perlino", black: "smoky cream", "seal brown": "perlino" };
const CHAMP: Record<Base, string> = { chestnut: "gold champagne", bay: "amber champagne", black: "classic champagne", "seal brown": "sable champagne" };
const DUN: Record<Base, string> = { chestnut: "red dun", bay: "bay dun", black: "grulla", "seal brown": "brown dun" };
const DUN_CREAM: Record<Base, string> = { chestnut: "dunalino", bay: "dunskin", black: "smoky grulla", "seal brown": "brown dunskin" };
const ROAN: Record<Base, string> = { chestnut: "red roan", bay: "bay roan", black: "blue roan", "seal brown": "brown roan" };

/** The color name a foal with this genotype would show (gray shows the color it is born with). */
export function colorName(g: Genotype): string {
  if (count(g.O, "O") === 2) return "Lethal white (does not survive)";
  const base = baseOf(g);
  const cr = count(g.Cr, "Cr");
  const prl = count(g.Prl, "Prl");
  const ch = has(g.Ch, "Ch");
  const dun = has(g.D, "D");
  const silver = has(g.Z, "Z") && base !== "chestnut";
  let name: string;
  if (ch) {
    name = cr ? CHAMP[base].replace("champagne", "cream champagne") : CHAMP[base];
    if (dun) name += " dun";
  } else if (cr === 2) {
    name = CREAM2[base] + (dun ? " dun" : "");
  } else if (cr === 1) {
    name = dun ? DUN_CREAM[base] : CREAM1[base];
    if (prl >= 1) name += " pearl";
  } else {
    name = dun ? DUN[base] : base;
    if (prl === 2) name += " pearl";
  }
  if (silver) name = `silver ${name}`;
  if (has(g.Rn, "Rn")) name = !ch && !cr && !dun && !silver && prl < 2 ? ROAN[base] : `${name} roan`;
  const to = has(g.TO, "TO"), fr = has(g.O, "O");
  if (to && fr) name += " tovero (tobiano and frame)";
  else if (to) name += " tobiano";
  else if (fr) name += " frame overo";
  if (has(g.G, "G")) name = `gray (born ${name})`;
  return (name[0] ?? "").toUpperCase() + name.slice(1);
}

const pairText = (id: LocusId, p: Pair) => (id === "E" || id === "A" ? `${p[0]}${p[1]}` : `${p[0]}/${p[1]}`);
/** Short genotype like "Ee aa Cr/n" listing only genes that are not plain "n/n". */
export function genotypeText(g: Genotype): string {
  return LOCI.map((l) => l.id).filter((id) => id === "E" || id === "A" || !(g[id][0] === "n" && g[id][1] === "n"))
    .map((id) => pairText(id, g[id])).join(" ");
}

export type FoalColor = { name: string; pct: number; genotypes: { text: string; pct: number }[] };
export type FoalResult = { colors: FoalColor[]; warnings: string[]; lethalWhitePct: number; grayPct: number };

/** Every foal color and its chance (in percent), most likely first. */
export function foalOdds(sire: Parent, dam: Parent): FoalResult {
  const ids = LOCI.map((l) => l.id);
  const per = ids.map((id) => crossLocus(choiceDist(id, sire[id] ?? DEFAULT_PARENT[id]), choiceDist(id, dam[id] ?? DEFAULT_PARENT[id])));
  const colors = new Map<string, { p: number; gts: Map<string, number> }>();
  const cur = {} as Genotype;
  let lethal = 0, gray = 0;
  const walk = (i: number, p: number) => {
    if (p < 1e-9) return;
    if (i === ids.length) {
      const name = colorName(cur);
      const c = colors.get(name) ?? { p: 0, gts: new Map() };
      c.p += p;
      const t = genotypeText(cur);
      c.gts.set(t, (c.gts.get(t) ?? 0) + p);
      colors.set(name, c);
      if (count(cur.O, "O") === 2) lethal += p;
      if (has(cur.G, "G")) gray += p;
      return;
    }
    for (const d of need(per[i], "per[i]")) { cur[need(ids[i], "locus id")] = d.g; walk(i + 1, p * d.p); }
  };
  walk(0, 1);
  const pct = (p: number) => Math.round(p * 1000) / 10;
  const out: FoalColor[] = [...colors.entries()].map(([name, c]) => ({
    name, pct: pct(c.p),
    genotypes: [...c.gts.entries()].map(([text, p]) => ({ text, pct: pct(p) })).sort((a, b) => b.pct - a.pct),
  })).sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name));
  const warnings: string[] = [];
  if (lethal > 0) warnings.push(`${pct(lethal)}% chance of a lethal white foal. Both parents may carry frame overo (O). A foal with two copies dies within days of birth. Test both horses before breeding.`);
  const notTested = ids.filter((id) => /\?$/.test(sire[id] ?? "") || /\?$/.test(dam[id] ?? ""));
  if (notTested.length) warnings.push(`Not tested: ${notTested.map((id) => LOCUS[id].short).join(", ")}. We used fair odds for these; a color test makes the numbers exact.`);
  return { colors: out, warnings, lethalWhitePct: pct(lethal), grayPct: pct(gray) };
}

// ---------------------------------------------------------------------------
// From a color name (as typed on a horse's record) to choices per gene.
// ---------------------------------------------------------------------------
export const COLOR_PRESETS = [
  "Chestnut", "Bay", "Black", "Seal brown", "Palomino", "Buckskin", "Smoky black", "Cremello", "Perlino", "Smoky cream",
  "Bay dun", "Red dun", "Grulla", "Dunskin", "Dunalino", "Gray", "Red roan", "Bay roan", "Blue roan",
  "Gold champagne", "Amber champagne", "Classic champagne", "Silver black", "Silver bay", "Chestnut pearl",
  "Bay tobiano", "Black tobiano", "Chestnut tobiano", "Bay frame overo", "Chestnut frame overo",
] as const;

/** Best guess at the choices for each gene from a color name. Anything it can't read stays "not known". */
export function parentFromColor(text: string | null | undefined): Parent {
  const p: Parent = { ...DEFAULT_PARENT };
  const t = ` ${(text ?? "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim()} `;
  if (!t.trim()) return p;
  const w = (...xs: string[]) => xs.some((x) => t.includes(` ${x} `) || t.includes(` ${x}`));
  const red = () => { p.E = "ee"; };
  const bay = () => { p.E = "E?"; p.A = "A?"; };
  const black = () => { p.E = "E?"; p.A = "aa"; };
  const brown = () => { p.E = "E?"; p.A = "At?"; };

  // Base color.
  if (w("chestnut", "sorrel", "palomino", "cremello", "red dun", "red roan", "dunalino", "gold champagne", "apricot")) red();
  else if (w("smoky black", "smoky cream", "grulla", "grullo", "blue roan", "classic champagne", "silver black", "black")) black();
  else if (w("seal brown", "brown buckskin", "sable champagne", "brown")) brown();
  else if (w("bay", "buckskin", "perlino", "dunskin", "dun", "amber champagne", "silver bay")) bay();
  // Dilutions and patterns.
  if (w("palomino", "buckskin", "smoky black", "dunskin", "dunalino", "smoky grulla")) p.Cr = "Crn";
  if (w("cremello", "perlino", "smoky cream")) p.Cr = "CrCr";
  if (w("dun", "grulla", "grullo", "dunskin", "dunalino")) p.D = "D?";
  if (w("gray", "grey")) p.G = "G?";
  if (w("roan")) p.Rn = "Rn?";
  if (w("champagne")) p.Ch = "Ch?";
  if (w("silver")) p.Z = "Zn";
  if (w("pearl", "apricot")) p.Prl = p.Cr === "Crn" ? "Prln" : "PrlPrl";
  if (w("tobiano", "tovero")) p.TO = "TO?";
  if (w("frame", "overo", "tovero") && !w("sabino", "splash")) p.O = "On";
  return p;
}
