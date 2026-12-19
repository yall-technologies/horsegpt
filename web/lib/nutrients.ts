// Nutrient math for the feed ration calculator: what a horse needs (NRC 2007) against what the feeds supply.
// Pure maths, no app imports (unit-tested in tests/unit/nutrients.test.mjs). Every number has its source in NUTRIENT_SOURCES.
// Guidance for healthy mature horses. Mares in foal or in milk, growing horses, and horses with laminitis, insulin
// resistance, Cushing's or kidney or liver disease need a plan from a vet or an equine nutritionist.

import type { Work } from "./ration";

import { need } from "../src/core/data/need.ts";
export type Keeper = "easy" | "average" | "hard";
export const KEEPERS: { key: Keeper; label: string; hint: string }[] = [
  { key: "easy", label: "Easy keeper", hint: "Gains weight on little: many ponies, drafts, Quarter Horses, warmbloods" },
  { key: "average", label: "Average", hint: "Holds weight on normal feed" },
  { key: "hard", label: "Hard keeper", hint: "Hard to keep weight on: many Thoroughbreds, nervous horses" },
];

export const LB_PER_KG = 2.2046226218;
export const G_PER_LB = 453.59237;
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Maintenance digestible energy, kcal per kg of body weight a day (NRC 2007: 0.1267, 0.1392, 0.1517 MJ/kg). */
export const DE_KCAL_PER_KG: Record<Keeper, number> = { easy: 30.3, average: 33.3, hard: 36.3 };
/** Work raises digestible energy by this multiple of maintenance: light +20%, moderate +40%, heavy +60%, very heavy +90%. */
export const WORK_DE_MULT: Record<Work, number> = { maintenance: 1, light: 1.2, moderate: 1.4, heavy: 1.6, very_heavy: 1.9 };
/** Crude protein, grams a day for a horse of 1,100 lb (500 kg): maintenance 630 (NRC 2007 average) and by work level. */
export const CP_G_1100LB: Record<Work, number> = { maintenance: 630, light: 699, moderate: 768, heavy: 862, very_heavy: 1004 };
const KG_1100LB = 1100 / LB_PER_KG;
/** Calcium and phosphorus at maintenance, grams per kg of body weight a day (20 g and 14 g for 500 kg). */
export const CA_G_PER_KG = 0.04;
export const P_G_PER_KG = 0.028;
/** Ca to P ratio: above 1 to 1; about 1.5 to 1 is the one to aim for. */
export const CA_P_MIN = 1;
export const CA_P_AIM = 1.5;
/** Sugar plus starch (NSC) as a percent of the diet's dry matter: 10 to 12 or less is "safe" for sensitive horses. */
export const NSC_SAFE_LOW = 10;
export const NSC_SAFE_MAX = 12;
/** One kg of gain costs about 20 Mcal of digestible energy above maintenance; one body condition point is about 16 to 20 kg. */
export const DE_MCAL_PER_KG_GAIN = 20;
export const KG_PER_BCS_POINT = { low: 16, high: 20 } as const;
/** A horse eats up to about 2.5 to 3.0 percent of its body weight in dry matter a day. */
export const MAX_DM_PCT_BW = 3.0;
/** Sodium for salt: mg of sodium per kg of body weight a day (NRC 1989 via Kentucky Equine Research), and salt is 39% sodium. */
export const NA_MG_PER_KG: Record<Work, [number, number]> = { maintenance: [20, 30], light: [50, 50], moderate: [90, 90], heavy: [90, 180], very_heavy: [180, 180] };
export const SODIUM_IN_SALT = 0.39;

export type Needs = { weightLb: number; weightKg: number; deMcal: number; cpG: number; caG: number; pG: number; saltG: { low: number; high: number } };

export function needs(weightLb: number, work: Work, keeper: Keeper = "average"): Needs {
  const kg = weightLb / LB_PER_KG;
  const na = NA_MG_PER_KG[work];
  return {
    weightLb, weightKg: r1(kg),
    deMcal: r2((kg * DE_KCAL_PER_KG[keeper] * WORK_DE_MULT[work]) / 1000),
    cpG: Math.round((CP_G_1100LB[work] * kg) / KG_1100LB),
    caG: r1(kg * CA_G_PER_KG), pG: r1(kg * P_G_PER_KG),
    saltG: { low: Math.round((kg * na[0]) / 1000 / SODIUM_IN_SALT), high: Math.round((kg * na[1]) / 1000 / SODIUM_IN_SALT) },
  };
}

/** Maintenance at one weight, plus (or minus) what it takes to reach another over a number of weeks. */
export type GoalPlan = { ok: true; mode: "gain" | "lose" | "hold"; kgChange: number; deMcal: number; extraMcal: number; bcsPoints: { low: number; high: number }; notes: string[] } | { ok: false; error: string };
export function goalPlan(currentLb: number, targetLb: number, weeks: number, work: Work, keeper: Keeper): GoalPlan {
  if (!(currentLb > 0) || !(targetLb > 0)) return { ok: false, error: "Enter today's weight and the weight you want." };
  const kgChange = (targetLb - currentLb) / LB_PER_KG;
  if (Math.abs(kgChange) < 0.5) return { ok: true, mode: "hold", kgChange: 0, deMcal: needs(currentLb, work, keeper).deMcal, extraMcal: 0, bcsPoints: { low: 0, high: 0 }, notes: ["Same weight: feed for maintenance."] };
  if (!(weeks >= 1 && weeks <= 104)) return { ok: false, error: "Pick how many weeks, from 1 to 104." };
  const bcs = { low: r1(Math.abs(kgChange) / KG_PER_BCS_POINT.high), high: r1(Math.abs(kgChange) / KG_PER_BCS_POINT.low) };
  if (kgChange > 0) {
    const extra = r2((kgChange * DE_MCAL_PER_KG_GAIN) / (weeks * 7));
    return { ok: true, mode: "gain", kgChange: r1(kgChange), extraMcal: extra, deMcal: r2(needs(currentLb, work, keeper).deMcal + extra), bcsPoints: bcs,
      notes: [`About ${DE_MCAL_PER_KG_GAIN} Mcal of digestible energy for each kilogram (2.2 lb) gained, on top of maintenance, spread over ${weeks} weeks.`, "Add calories in steps over 1 to 2 weeks. Fat (oil) and beet pulp or soaked hay cubes add energy without a big starch load."] };
  }
  // Losing: feed maintenance for the target weight, and never cut forage to nothing.
  const base = needs(currentLb, work, keeper).deMcal;
  const target = needs(targetLb, work, keeper).deMcal;
  return { ok: true, mode: "lose", kgChange: r1(kgChange), extraMcal: r2(target - base), deMcal: target, bcsPoints: bcs,
    notes: ["This feeds the energy a horse of the target weight needs, a common starting point. Add exercise rather than cutting forage.", "Do not drop hay below 1.5 percent of body weight, and never starve a horse. Ask your vet to set the pace."] };
}

// ------------------------------------------------------------------ feeds
export type FeedKind = "hay" | "grain" | "supplement" | "other";
export type Feed = {
  name: string; kind: FeedKind;
  /** Pounds a day as fed (what you weigh on the scale). */
  lbPerDay: number;
  /** Percent dry matter as fed (hay about 85 to 90). */
  dmPct: number;
  /** All the nutrient numbers are on a dry-matter basis, the way a hay test reports them. */
  deMcalLb: number; cpPct: number; nscPct: number | null; caPct: number; pPct: number;
  /** Price of one bag or bale and what it weighs, for the cost. */
  price?: number | null; packageLb?: number | null;
};

export type TypicalFeed = Omit<Feed, "lbPerDay" | "price" | "packageLb"> & { key: string; note: string };
/** Typical values (Oklahoma State Extension, dry-matter basis). A hay test of YOUR hay beats these every time. NSC is not listed there, so it stays blank. */
export const TYPICAL_FEEDS: TypicalFeed[] = [
  { key: "grass_hay", name: "Grass hay (Bermudagrass, typical)", kind: "hay", dmPct: 87, deMcalLb: 0.9, cpPct: 13, nscPct: null, caPct: 0.4, pPct: 0.2, note: "Typical values only: send a sample for a hay test." },
  { key: "legume_hay", name: "Alfalfa or legume hay (typical)", kind: "hay", dmPct: 84, deMcalLb: 1.2, cpPct: 20, nscPct: null, caPct: 1.5, pPct: 0.3, note: "Rich in protein and calcium." },
  { key: "oats", name: "Oats (typical)", kind: "grain", dmPct: 89, deMcalLb: 1.5, cpPct: 13.6, nscPct: null, caPct: 0.07, pPct: 0.3, note: "Low in calcium: balance with hay or a mineral feed." },
  { key: "soy_hulls", name: "Soybean hulls (typical)", kind: "grain", dmPct: 89, deMcalLb: 1.0, cpPct: 13.9, nscPct: null, caPct: 0.63, pPct: 0.17, note: "A fiber feed for calories without much starch." },
  { key: "soybean_meal", name: "Soybean meal (typical)", kind: "supplement", dmPct: 89, deMcalLb: 1.7, cpPct: 54, nscPct: null, caPct: 0.35, pPct: 0.7, note: "A protein source." },
];

export type Supply = { dmLb: number; deMcal: number; cpG: number; caG: number; pG: number; nscPct: number | null; nscMissing: string[]; forageAsFedLb: number; costPerDay: number | null; costMissing: string[] };
const dmOf = (f: Feed) => (f.lbPerDay * f.dmPct) / 100;

export function supply(feeds: Feed[]): Supply {
  let dm = 0, de = 0, cp = 0, ca = 0, p = 0, nscSum = 0, nscDm = 0, forage = 0, cost = 0;
  const nscMissing: string[] = [], costMissing: string[] = [];
  for (const f of feeds) {
    const d = dmOf(f);
    dm += d; de += d * f.deMcalLb; cp += (d * f.cpPct / 100) * G_PER_LB; ca += (d * f.caPct / 100) * G_PER_LB; p += (d * f.pPct / 100) * G_PER_LB;
    if (f.kind === "hay") forage += f.lbPerDay;
    if (f.nscPct == null) { if (d > 0) nscMissing.push(f.name); } else { nscSum += d * f.nscPct; nscDm += d; }
    if (f.price != null && f.packageLb) cost += (f.lbPerDay * f.price) / f.packageLb; else if (f.lbPerDay > 0) costMissing.push(f.name);
  }
  return { dmLb: r2(dm), deMcal: r2(de), cpG: Math.round(cp), caG: r1(ca), pG: r1(p), nscPct: nscDm > 0 && !nscMissing.length ? r1(nscSum / nscDm) : null, nscMissing, forageAsFedLb: r1(forage),
    costPerDay: feeds.some((f) => f.price != null && f.packageLb) ? r2(cost) : null, costMissing };
}

export const DAYS_PER_MONTH = 30;
export const monthly = (perDay: number | null) => (perDay == null ? null : r2(perDay * DAYS_PER_MONTH));

export type Row = { key: "de" | "cp" | "ca" | "p"; label: string; need: number; have: number; pct: number; unit: string; status: "under" | "ok" | "over"; plain: string };
export type Check = { rows: Row[]; caP: { ratio: number | null; status: "low" | "ok" | "good" | "unknown"; plain: string }; nsc: { pct: number | null; status: "ok" | "border" | "high" | "unknown" | "off"; plain: string }; warnings: string[] };

const pctOf = (have: number, need: number) => (need > 0 ? Math.round((have / need) * 100) : 0);

/** Supply against need. Energy is "on target" within 10 percent either way; protein, calcium and phosphorus "meet" at 100 percent or more (they are minimums). */
export function check(n: { deMcal: number; cpG: number; caG: number; pG: number }, s: Supply, o: { weightLb: number; sensitive: boolean }): Check {
  const mk = (key: Row["key"], label: string, need: number, have: number, unit: string, band: boolean): Row => {
    const pct = pctOf(have, need);
    const raw = need > 0 ? have / need : 0; // decide on the exact ratio, not the rounded percent
    const status: Row["status"] = band ? (raw < 0.9 - 1e-9 ? "under" : raw > 1.1 + 1e-9 ? "over" : "ok") : (raw < 1 ? "under" : "ok");
    const gap = r1(Math.abs(have - need));
    const plain = status === "under" ? `Short by about ${gap} ${unit}.` : status === "over" ? `About ${gap} ${unit} more than needed: expect weight gain.` : band ? "On target." : "Meets the minimum.";
    return { key, label, need, have, pct, unit, status, plain };
  };
  const rows = [mk("de", "Energy (digestible)", n.deMcal, s.deMcal, "Mcal", true), mk("cp", "Protein (crude)", n.cpG, s.cpG, "g", false), mk("ca", "Calcium", n.caG, s.caG, "g", false), mk("p", "Phosphorus", n.pG, s.pG, "g", false)];
  const ratio = s.pG > 0 ? r2(s.caG / s.pG) : null;
  const caP: Check["caP"] = ratio == null ? { ratio, status: "unknown", plain: "Add feeds to see the calcium to phosphorus ratio." }
    : ratio < CA_P_MIN ? { ratio, status: "low", plain: `Calcium to phosphorus is ${ratio} to 1. It should stay above 1 to 1 (about ${CA_P_AIM} to 1 is best). Wheat by-products and many grains are high in phosphorus; alfalfa hay is high in calcium (see the typical values).` }
    : ratio < CA_P_AIM ? { ratio, status: "ok", plain: `Calcium to phosphorus is ${ratio} to 1: above 1 to 1, as it should be. About ${CA_P_AIM} to 1 is best.` }
    : { ratio, status: "good", plain: `Calcium to phosphorus is ${ratio} to 1: good.` };
  const warnings: string[] = [];
  const nsc: Check["nsc"] = !o.sensitive ? { pct: s.nscPct, status: "off", plain: "Switch on the sugar check for easy keepers, overweight horses, or any horse with laminitis, insulin resistance or Cushing's." }
    : s.dmLb <= 0 ? { pct: null, status: "unknown", plain: "Add feeds to check sugar and starch." }
    : s.nscPct == null ? { pct: null, status: "unknown", plain: `Can't check: no sugar-plus-starch (NSC) number for ${s.nscMissing.join(", ")}. Get a hay test (it reports NSC) and read the feed tag for grain.` }
    : s.nscPct > NSC_SAFE_MAX ? { pct: s.nscPct, status: "high", plain: `Sugar plus starch is ${s.nscPct}% of the diet. Over ${NSC_SAFE_MAX}% is too high for a horse at risk of laminitis: choose a lower-NSC hay (get it tested) and cut grain. Ask your vet.` }
    : s.nscPct > NSC_SAFE_LOW ? { pct: s.nscPct, status: "border", plain: `Sugar plus starch is ${s.nscPct}% of the diet: on the line (${NSC_SAFE_LOW} to ${NSC_SAFE_MAX}% or less is considered safe). Lean toward the low end for a horse that has had laminitis.` }
    : { pct: s.nscPct, status: "ok", plain: `Sugar plus starch is ${s.nscPct}% of the diet: at or under ${NSC_SAFE_LOW}%.` };
  if (nsc.status === "high") warnings.push(nsc.plain);
  const dmPct = o.weightLb > 0 ? (s.dmLb / o.weightLb) * 100 : 0;
  if (dmPct > MAX_DM_PCT_BW) warnings.push(`That is ${r1(dmPct)}% of body weight in dry matter. Most horses eat no more than about 2.5 to 3% a day: check the amounts.`);
  if (s.dmLb > 0 && o.weightLb > 0 && (s.forageAsFedLb / o.weightLb) * 100 < 1.5) warnings.push("Less than 1.5% of body weight in hay a day. Forage should be the base of the ration: the gut needs it.");
  if (need(rows[0], "rows[0]").status === "over") warnings.push("Energy is over what the horse needs. Fine for a horse that should gain; otherwise expect weight gain.");
  return { rows, caP, nsc, warnings };
}

/** A feed plan item for one meal, with the nutrients attached (saved in feed_items.nutrients). */
export type PlanFeed = { kind: "hay" | "grain" | "supplement" | "other"; product: string; amount: number; unit: "lb"; nutrients: Record<string, number | string | null> };
export function planFromFeeds(feeds: Feed[], meals: number): PlanFeed[] {
  const m = Math.min(4, Math.max(1, Math.round(meals)));
  return feeds.filter((f) => f.lbPerDay > 0 && f.name.trim()).map((f) => ({
    kind: f.kind, product: f.name.trim().slice(0, 120), amount: r2(f.lbPerDay / m), unit: "lb" as const,
    nutrients: { basis: "dry_matter", dm_pct: f.dmPct, de_mcal_lb: f.deMcalLb, cp_pct: f.cpPct, nsc_pct: f.nscPct, ca_pct: f.caPct, p_pct: f.pPct,
      price: f.price ?? null, package_lb: f.packageLb ?? null },
  }));
}

/** Read nutrients back from feed_items.nutrients (anything odd gives null). */
export function readNutrients(n: unknown): Omit<Feed, "name" | "kind" | "lbPerDay"> | null {
  if (!n || typeof n !== "object") return null;
  const o = n as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const de = num(o.de_mcal_lb), cp = num(o.cp_pct), ca = num(o.ca_pct), p = num(o.p_pct), dm = num(o.dm_pct);
  if (de == null || cp == null || ca == null || p == null || dm == null) return null;
  return { dmPct: dm, deMcalLb: de, cpPct: cp, nscPct: num(o.nsc_pct), caPct: ca, pPct: p, price: num(o.price), packageLb: num(o.package_lb) };
}

export const MARE_NOTE = "Mares in the last third of pregnancy or in milk need much more than this: energy rises about 14% by month 9 and 23% by month 11, and a mare making milk needs roughly double. Growing horses need a different plan too. Ask your vet or an equine nutritionist to build the ration.";

export const NUTRIENT_SOURCES = [
  { label: "PMC (NRC 2007 table of maintenance digestible energy, MJ per kg)", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7201169/table/T10", supports: "NRC 2007 maintenance DE 0.1267, 0.1392, 0.1517 MJ/kg = 30.3, 33.3, 36.3 kcal/kg (easy, average, hard).", checked: "checked 2026-12-16 (the table labels them sedentary, average, elevated; easy/hard keeper naming follows the Merck table)" },
  { label: "Merck Veterinary Manual: Energy requirements of work for light horses", href: "https://www.msdvetmanual.com/multimedia/table/estimated-energy-requirements-of-work-for-light-horses-and-desirable-body-condition-scores", supports: "Work multiples of maintenance DE: light 1.2, moderate 1.4, heavy 1.6, very heavy 1.9 (adapted from NRC 2007).", checked: "checked 2026-12-16 (the page prints 0.0363 for very heavy; we use the keeper's own number times 1.9)" },
  { label: "Merck Veterinary Manual: Daily nutrient requirements of mature horses", href: "https://www.msdvetmanual.com/multimedia/table/estimated-average-daily-nutrient-requirements-of-mature-over-3-to-4-years-of-age-horses-and-ponies", supports: "Maintenance, 500 kg: 16.7 Mcal DE, 630 g crude protein, 20 g calcium, 14 g phosphorus. Late pregnancy and milk numbers.", checked: "checked 2026-12-16" },
  { label: "Mississippi State Extension: Protein requirements for mature horses", href: "https://extension.msstate.edu/publications/protein-requirements-for-mature-horses", supports: "Crude protein for a 1,100 lb horse (NRC 2007): maintenance 630 g; light 699, moderate 768, heavy 862, very heavy 1,004 g.", checked: "checked 2026-12-16" },
  { label: "Merck Veterinary Manual: Nutritional requirements of horses", href: "https://www.msdvetmanual.com/management-and-nutrition/nutrition-horses/nutritional-requirements-of-horses", supports: "Ca:P above 1:1, about 1.5:1 best; pregnancy energy rises 14% month 9, 23% month 11; lactation adds 792 kcal DE per kg milk.", checked: "checked 2026-12-16 (page text was cut off, later sections not read)" },
  { label: "Penn State Extension: Understanding a hay analysis", href: "https://extension.psu.edu/understanding-a-hay-analysis", supports: "Hay DE usually 0.75 to 1.0 Mcal/lb; NSC under 10 to 12% for laminitis and metabolic disorders.", checked: "checked 2026-12-16" },
  { label: "University of Minnesota Extension: Managing forage carbohydrate content", href: "https://extension.umn.edu/horse-nutrition/managing-forage-carbohydrate-content", supports: "Safe carbohydrate content for sensitive horses is 10 to 12 percent or less; 12 percent total diet limit.", checked: "checked 2026-12-16" },
  { label: "Oklahoma State Extension: Evaluating rations for horses", href: "https://extension.okstate.edu/fact-sheets/evaluating-rations-for-horses", supports: "Typical feed values (dry matter, DE Mcal/lb, protein, calcium, phosphorus) for Bermudagrass hay, legume hay, oats, soybean hulls, soybean meal.", checked: "checked 2026-12-16 (no NSC and no beet pulp listed: NSC left blank, beet pulp not offered as a typical)" },
  { label: "Kentucky Equine Research: Advances and gaps in energy nutrition", href: "https://ker.com/wp-content/uploads/Advances-and-Gaps-in-Energy-Nutrition.pdf", supports: "About 20 Mcal DE above maintenance per kg of gain; each body condition point needs about 16 to 20 kg of weight gain.", checked: "checked 2026-12-16" },
  { label: "Kentucky Equine Research: Macrominerals, sodium, potassium and chloride", href: "https://ker.com/wp-content/uploads/Macrominerals-Sodium-Potassium-and-Chloride.pdf", supports: "Sodium 10 to 15 g a day for a 500 kg horse at rest, 25 g light work, 45 g moderate, 90 g strenuous; salt is 39% sodium.", checked: "checked 2026-12-16 (cites NRC 1989, not 2007)" },
] as const;
