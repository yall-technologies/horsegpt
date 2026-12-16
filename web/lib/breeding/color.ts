// Foal color and genetics calculator. Pure helpers, safe in the browser and in unit tests.
//
// Genes: Extension (E/e), Agouti (A/a), Cream (Cr), Pearl (prl), Dun (D), Champagne (Ch), Silver (Z),
// Gray (G), Roan (Rn), Tobiano (To), Frame overo (O), Splash (SW1), Leopard (LP).
// Each parent: a visible color and pattern, plus any gene tests. A gene without a test is filled in from what the
// color shows: a hidden recessive or an unknown "one or two copies" counts each possible pair as equally likely.
// Rare hidden genes (pearl; silver or champagne a color can't show) are taken as absent unless tested.

export type Locus = "E" | "A" | "Cr" | "prl" | "D" | "Ch" | "Z" | "G" | "Rn" | "To" | "O" | "SW1" | "LP";
export const LOCI: Locus[] = ["E", "A", "Cr", "prl", "D", "Ch", "Z", "G", "Rn", "To", "O", "SW1", "LP"];

/** Allele names per locus: [dominant/variant, wild]. Genotypes are written "E/e" with the variant first. */
export const ALLELES: Record<Locus, [string, string]> = {
  E: ["E", "e"], A: ["A", "a"], Cr: ["Cr", "n"], prl: ["prl", "n"], D: ["D", "nd2"], Ch: ["Ch", "n"], Z: ["Z", "n"],
  G: ["G", "g"], Rn: ["Rn", "n"], To: ["To", "n"], O: ["O", "n"], SW1: ["SW1", "n"], LP: ["LP", "n"],
};

export const GENE_NAMES: Record<Locus, string> = {
  E: "Extension (red / black)", A: "Agouti (bay / black)", Cr: "Cream", prl: "Pearl", D: "Dun", Ch: "Champagne", Z: "Silver",
  G: "Gray", Rn: "Roan", To: "Tobiano", O: "Frame overo", SW1: "Splash white", LP: "Leopard (appaloosa)",
};

/** Number of variant copies: 0, 1 or 2. */
export type Copies = 0 | 1 | 2;
export type Dist = [number, number, number]; // chance of 0, 1, 2 copies

export const genotypeText = (l: Locus, c: Copies) => {
  const [v, w] = ALLELES[l];
  return c === 2 ? `${v}/${v}` : c === 1 ? `${v}/${w}` : `${w}/${w}`;
};

export const BASE_COLORS = [
  ["chestnut", "Chestnut or sorrel"], ["bay", "Bay"], ["black", "Black"], ["brown", "Brown"],
  ["palomino", "Palomino"], ["buckskin", "Buckskin"], ["smoky_black", "Smoky black"],
  ["cremello", "Cremello"], ["perlino", "Perlino"], ["smoky_cream", "Smoky cream"],
  ["red_dun", "Red dun"], ["bay_dun", "Bay dun (dun)"], ["grullo", "Grullo"], ["dunalino", "Dunalino"], ["dunskin", "Dunskin"],
  ["gold_champagne", "Gold champagne"], ["amber_champagne", "Amber champagne"], ["classic_champagne", "Classic champagne"],
  ["silver_bay", "Silver bay"], ["silver_black", "Silver black (chocolate)"],
  ["unknown", "Not sure (for example a gray horse)"],
] as const;
export type BaseColor = (typeof BASE_COLORS)[number][0];
export const isBaseColor = (s: string): s is BaseColor => BASE_COLORS.some(([k]) => k === s);

export const PATTERNS = [["G", "Gray"], ["Rn", "Roan"], ["To", "Tobiano"], ["O", "Frame overo"], ["SW1", "Splash white"], ["LP", "Appaloosa (leopard)"]] as const;
export type PatternLocus = (typeof PATTERNS)[number][0];

export type Parent = {
  color: BaseColor;
  patterns: Partial<Record<PatternLocus, boolean>>;
  tests: Partial<Record<Locus, Copies>>;
};

// What a color says about each gene: a set of allowed copy counts (all equally likely unless tested).
const ANY: Copies[] = [0, 1, 2];
const SOME: Copies[] = [1, 2];
const NONE: Copies[] = [0];
const ONE: Copies[] = [1];
const TWO: Copies[] = [2];

type Shows = Partial<Record<Locus, Copies[]>>;
const RED: Shows = { E: NONE };                  // chestnut base: agouti hidden
const BAY: Shows = { E: SOME, A: SOME };
const BLACK: Shows = { E: SOME, A: NONE };

const COLOR_SHOWS: Record<BaseColor, Shows> = {
  chestnut: { ...RED, Cr: NONE, D: NONE, Ch: NONE },
  bay: { ...BAY, Cr: NONE, D: NONE, Ch: NONE, Z: NONE },
  brown: { ...BAY, Cr: NONE, D: NONE, Ch: NONE, Z: NONE },
  black: { ...BLACK, Cr: NONE, D: NONE, Ch: NONE, Z: NONE },
  palomino: { ...RED, Cr: ONE, D: NONE, Ch: NONE },
  buckskin: { ...BAY, Cr: ONE, D: NONE, Ch: NONE, Z: NONE },
  smoky_black: { ...BLACK, Cr: ONE, D: NONE, Ch: NONE, Z: NONE },
  cremello: { ...RED, Cr: TWO, D: NONE, Ch: NONE },
  perlino: { ...BAY, Cr: TWO, D: NONE, Ch: NONE },
  smoky_cream: { ...BLACK, Cr: TWO, D: NONE, Ch: NONE },
  red_dun: { ...RED, Cr: NONE, D: SOME, Ch: NONE },
  bay_dun: { ...BAY, Cr: NONE, D: SOME, Ch: NONE, Z: NONE },
  grullo: { ...BLACK, Cr: NONE, D: SOME, Ch: NONE, Z: NONE },
  dunalino: { ...RED, Cr: ONE, D: SOME, Ch: NONE },
  dunskin: { ...BAY, Cr: ONE, D: SOME, Ch: NONE, Z: NONE },
  gold_champagne: { ...RED, Cr: NONE, D: NONE, Ch: SOME },
  amber_champagne: { ...BAY, Cr: NONE, D: NONE, Ch: SOME, Z: NONE },
  classic_champagne: { ...BLACK, Cr: NONE, D: NONE, Ch: SOME, Z: NONE },
  silver_bay: { ...BAY, Cr: NONE, D: NONE, Ch: NONE, Z: SOME },
  silver_black: { ...BLACK, Cr: NONE, D: NONE, Ch: NONE, Z: SOME },
  unknown: {},
};

// Hidden genes we don't guess at (pearl, silver on a chestnut, and the dilutions when the color isn't known) are
// taken as absent without a test: they are rare, and guessing would inflate rare colors.

export type GeneSource = "test" | "color" | "assumed";
export type ParentGenes = Record<Locus, { dist: Dist; source: GeneSource; options: Copies[] }>;

const evenly = (opts: Copies[]): Dist => {
  const d: Dist = [0, 0, 0];
  for (const c of opts) d[c] += 1 / opts.length;
  return d;
};

/** Each gene's possible copy counts for a parent, from tests first, then the color and patterns shown. */
export function parentGenes(p: Parent): ParentGenes {
  const shows = COLOR_SHOWS[p.color] ?? {};
  const out = {} as ParentGenes;
  for (const l of LOCI) {
    const tested = p.tests[l];
    if (tested === 0 || tested === 1 || tested === 2) { out[l] = { dist: evenly([tested]), source: "test", options: [tested] }; continue; }
    const pat = (PATTERNS as readonly (readonly [string, string])[]).some(([k]) => k === l);
    if (pat) {
      const on = Boolean(p.patterns[l as PatternLocus]);
      // A living frame overo is always O/n: O/O foals don't survive.
      const opts = !on ? NONE : l === "O" ? ONE : SOME;
      out[l] = { dist: evenly(opts), source: "color", options: opts };
      continue;
    }
    const s = shows[l];
    if (s) {
      // A hidden gene a color can't show (silver on chestnut, agouti on chestnut): rare ones absent, agouti any.
      out[l] = { dist: evenly(s), source: "color", options: s };
    } else if (l === "A" || l === "E") {
      // Agouti hidden on a chestnut, or base genes of a horse whose color isn't known: any pair.
      out[l] = { dist: evenly(ANY), source: "assumed", options: ANY };
    } else {
      // RARE_HIDDEN (pearl, silver on a chestnut, cream/dun/champagne when the color is unknown): absent unless tested.
      out[l] = { dist: evenly(NONE), source: "assumed", options: NONE };
    }
  }
  return out;
}

/** Chance a parent passes on the variant allele, from its copy distribution. */
const passes = (d: Dist) => d[1] * 0.5 + d[2];

/** Foal copy distribution at one gene from two parents. */
export function crossLocus(a: Dist, b: Dist): Dist {
  const pa = passes(a);
  const pb = passes(b);
  return [(1 - pa) * (1 - pb), pa * (1 - pb) + (1 - pa) * pb, pa * pb];
}

const BASE_LOCI: Locus[] = ["E", "A", "Cr", "prl", "D", "Ch", "Z"];
const PATTERN_LOCI: Locus[] = ["G", "Rn", "To", "O", "SW1", "LP"];

type Geno = Partial<Record<Locus, Copies>>;

/** Color name from the base-color genes. */
export function baseColorName(g: Geno): string {
  const e = g.E ?? 0, a = g.A ?? 0, cr = g.Cr ?? 0, prl = g.prl ?? 0, d = g.D ?? 0, ch = g.Ch ?? 0, z = g.Z ?? 0;
  const base: "chestnut" | "bay" | "black" = e === 0 ? "chestnut" : a > 0 ? "bay" : "black";
  let name: string;
  if (ch > 0) {
    name = { chestnut: "gold champagne", bay: "amber champagne", black: "classic champagne" }[base];
    if (cr > 0) name = `${name} with cream${cr === 2 ? " (ivory)" : ""}`;
  } else if (cr === 2) {
    name = { chestnut: "cremello", bay: "perlino", black: "smoky cream" }[base];
  } else if (cr === 1 && prl === 2) {
    name = `${base} pearl with cream (looks like a pale double dilute)`;
  } else if (cr === 1) {
    name = { chestnut: "palomino", bay: "buckskin", black: "smoky black" }[base];
  } else if (prl === 2) {
    name = `${base} pearl`;
  } else {
    name = base;
  }
  if (d > 0 && ch === 0) {
    if (cr === 0 && prl < 2) name = { chestnut: "red dun", bay: "bay dun", black: "grullo" }[base];
    else if (cr === 1 && prl < 2) name = { chestnut: "dunalino", bay: "dunskin", black: "smoky grullo" }[base];
    else name = `${name} with dun`;
  } else if (d > 0) {
    name = `${name} with dun`;
  }
  if (z > 0 && base !== "chestnut") name = `silver ${name}`;
  return name;
}

const PATTERN_WORDS: Record<string, string> = { G: "gray", Rn: "roan", To: "tobiano", O: "frame overo", SW1: "splash white", LP: "appaloosa pattern" };

export type FoalOutcome = {
  name: string;                 // "bay tobiano", "palomino", "lethal white (O/O)"
  chance: number;               // 0..1
  genotypes: { text: string; chance: number }[]; // most likely gene pairs for this color, relevant genes only
  lethal: boolean;
};

export type CrossResult = {
  outcomes: FoalOutcome[];
  warnings: string[];
  perGene: { locus: Locus; foal: Dist; sire: ParentGenes[Locus]; dam: ParentGenes[Locus] }[];
};

/** Every foal color with its chance, from two parents. Outcomes under 0.1% are dropped. */
export function foalColors(sire: Parent, dam: Parent): CrossResult {
  const sg = parentGenes(sire);
  const dg = parentGenes(dam);
  const foal = {} as Record<Locus, Dist>;
  for (const l of LOCI) foal[l] = crossLocus(sg[l].dist, dg[l].dist);

  // Base color: join the base genes that vary.
  let base: { geno: Geno; p: number }[] = [{ geno: {}, p: 1 }];
  for (const l of BASE_LOCI) {
    const next: typeof base = [];
    for (const b of base) for (const c of [0, 1, 2] as Copies[]) {
      const q = foal[l][c];
      if (q > 1e-9) next.push({ geno: { ...b.geno, [l]: c }, p: b.p * q });
    }
    base = next;
  }
  // Patterns: each gene on its own.
  let pats: { geno: Geno; p: number }[] = [{ geno: {}, p: 1 }];
  for (const l of PATTERN_LOCI) {
    const next: typeof pats = [];
    for (const b of pats) for (const c of [0, 1, 2] as Copies[]) {
      const q = foal[l][c];
      if (q > 1e-9) next.push({ geno: { ...b.geno, [l]: c }, p: b.p * q });
    }
    pats = next;
  }

  const byName = new Map<string, { chance: number; geno: Map<string, number>; lethal: boolean }>();
  for (const b of base) {
    const bn = baseColorName(b.geno);
    for (const pt of pats) {
      const p = b.p * pt.p;
      if (p < 1e-9) continue;
      const lethal = pt.geno.O === 2;
      let name: string;
      if (lethal) name = "lethal white (O/O): the foal would not survive";
      else {
        const marks = PATTERN_LOCI.filter((l) => (pt.geno[l] ?? 0) > 0).map((l) => PATTERN_WORDS[l]);
        const gray = marks.includes("gray");
        const rest = marks.filter((m) => m !== "gray");
        name = gray ? `gray (born ${[bn, ...rest].join(" ")})` : [bn, ...rest].join(" ");
      }
      const relevant: Locus[] = [...BASE_LOCI, ...PATTERN_LOCI].filter((l) => {
        const g = { ...b.geno, ...pt.geno }[l] ?? 0;
        return l === "E" || l === "A" || g > 0 || (foal[l][1] + foal[l][2] > 1e-9);
      });
      const all = { ...b.geno, ...pt.geno };
      const text = relevant.map((l) => genotypeText(l, (all[l] ?? 0) as Copies)).join(" ");
      const cur = byName.get(name) ?? { chance: 0, geno: new Map<string, number>(), lethal };
      cur.chance += p;
      cur.geno.set(text, (cur.geno.get(text) ?? 0) + p);
      byName.set(name, cur);
    }
  }
  const outcomes: FoalOutcome[] = [...byName.entries()]
    .map(([name, v]) => ({
      name, chance: v.chance, lethal: v.lethal,
      genotypes: [...v.geno.entries()].map(([text, chance]) => ({ text, chance })).sort((x, y) => y.chance - x.chance).slice(0, 4),
    }))
    .filter((o) => o.chance >= 0.001)
    .sort((x, y) => Number(x.lethal) - Number(y.lethal) || y.chance - x.chance);

  const warnings: string[] = [];
  if (foal.O[2] > 1e-9) warnings.push(`Both parents can pass frame overo (O). About ${Math.round(foal.O[2] * 1000) / 10}% of foals would be lethal white (O/O) and die within days. Test both parents for frame (LWO) before breeding.`);
  else if (sg.O.options.includes(1) || dg.O.options.includes(1)) warnings.push("Frame overo (O) can hide on a horse with little white. Test the other parent for frame (LWO) before breeding.");
  if (foal.LP[2] > 1e-9) warnings.push(`About ${Math.round(foal.LP[2] * 1000) / 10}% of foals could be LP/LP: often few-spot or snowcap, and night blind (CSNB).`);
  if (foal.SW1[2] > 1e-9) warnings.push("Two splash (SW1) copies are linked with deafness in some horses; most hear normally.");
  const perGene = LOCI.map((l) => ({ locus: l, foal: foal[l], sire: sg[l], dam: dg[l] }));
  return { outcomes, warnings, perGene };
}

export const chanceText = (p: number) => {
  const v = Math.round(p * 1000) / 10;
  return `${Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1)}%`;
};

/** Best guess of a base color key from a free-text color ("Sorrel", "Bay roan", "Palomino tobiano"). */
export function guessColor(text: string | null | undefined): { color: BaseColor; patterns: Partial<Record<PatternLocus, boolean>> } {
  const t = String(text ?? "").toLowerCase();
  const patterns: Partial<Record<PatternLocus, boolean>> = {};
  if (/gr[ae]y/.test(t) && !/grullo|grulla/.test(t)) patterns.G = true;
  if (/roan/.test(t)) patterns.Rn = true;
  if (/tobiano|paint|pinto/.test(t)) patterns.To = true;
  if (/overo|frame/.test(t)) patterns.O = true;
  if (/splash/.test(t)) patterns.SW1 = true;
  if (/appaloosa|leopard|blanket|few ?spot/.test(t)) patterns.LP = true;
  const pick = (): BaseColor => {
    if (/dunalino/.test(t)) return "dunalino";
    if (/dunskin/.test(t)) return "dunskin";
    if (/grull/.test(t)) return "grullo";
    if (/red dun/.test(t)) return "red_dun";
    if (/\bdun\b/.test(t)) return "bay_dun";
    if (/cremello/.test(t)) return "cremello";
    if (/perlino/.test(t)) return "perlino";
    if (/smoky cream/.test(t)) return "smoky_cream";
    if (/smoky black/.test(t)) return "smoky_black";
    if (/palomino/.test(t)) return "palomino";
    if (/buckskin/.test(t)) return "buckskin";
    if (/gold champagne/.test(t)) return "gold_champagne";
    if (/amber champagne/.test(t)) return "amber_champagne";
    if (/champagne/.test(t)) return "classic_champagne";
    if (/silver/.test(t)) return /black|chocolate/.test(t) ? "silver_black" : "silver_bay";
    if (/blue roan/.test(t)) return "black";
    if (/sorrel|chestnut|red/.test(t)) return "chestnut";
    if (/brown/.test(t)) return "brown";
    if (/bay/.test(t)) return "bay";
    if (/black/.test(t)) return "black";
    return "unknown";
  };
  return { color: pick(), patterns };
}
