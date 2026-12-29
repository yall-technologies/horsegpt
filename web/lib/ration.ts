// Feed ration calculator: daily forage, concentrate and water ranges from body weight and work.
// Pure maths, no app imports (unit-tested in tests/unit/ration.test.mjs). Our own tables, built on the ranges
// university extension services publish: a horse eats about 1.5 to 2.5 percent of its body weight in forage
// per day (never under 1 percent), and concentrate grows with work but stays small per meal.
// Guidance for a healthy adult. Easy keepers, foals, mares in foal or milk, and horses with laminitis, insulin
// resistance, ulcers or kidney or liver disease need a vet's plan, so the calculator says so.

export type Work = "maintenance" | "light" | "moderate" | "heavy" | "very_heavy";
export const WORK: { key: Work; label: string; hint: string }[] = [
  { key: "maintenance", label: "Rest or very little work", hint: "Pasture or stall, not ridden or ridden rarely" },
  { key: "light", label: "Light work", hint: "1 to 3 hours a week: easy rides, walk and trot" },
  { key: "moderate", label: "Moderate work", hint: "4 to 5 hours a week: regular lessons, trail, schooling" },
  { key: "heavy", label: "Heavy work", hint: "5 to 6 hours a week: hard training, regular showing, ranch work" },
  { key: "very_heavy", label: "Very heavy work", hint: "Racing, eventing or endurance training" },
];

/** Concentrate (grain or a fortified feed), as a percent of body weight per day, as fed. */
const CONC: Record<Work, [number, number]> = {
  maintenance: [0, 0.3], light: [0.3, 0.6], moderate: [0.6, 1.0], heavy: [1.0, 1.5], very_heavy: [1.5, 2.0],
};
/** Forage as a percent of body weight per day. Harder work leans on the low end because concentrate fills part of the gap. */
const FORAGE: Record<Work, [number, number]> = {
  maintenance: [1.5, 2.5], light: [1.5, 2.5], moderate: [1.5, 2.2], heavy: [1.5, 2.0], very_heavy: [1.5, 1.8],
};
/** Water in US gallons per 100 lb of body weight per day: a baseline range that grows with work and heat. */
const WATER: Record<Work, [number, number]> = {
  maintenance: [0.5, 1.0], light: [0.6, 1.1], moderate: [0.7, 1.3], heavy: [0.8, 1.5], very_heavy: [1.0, 1.8],
};
/** Most concentrate in one meal, as a percent of body weight (about 4 lb for 1,000 lb). University of Minnesota Extension says 0.3 to 0.4 for grain. */
export const MEAL_CAP_PCT = 0.4;
export const HAY_FLAKE_LB = 4; // a rough flake from a small square bale; bales vary, so weigh yours

export type RationInput = {
  weightLb: number;
  work: Work;
  /** Hot weather: more water. */
  hot?: boolean;
  /** Meals per day for the split, 2 to 4. */
  meals?: number;
};
export type Range = { low: number; high: number };
export type Ration = {
  ok: true;
  weightLb: number;
  forageLb: Range;
  forageFlakes: Range;
  concentrateLb: Range;
  /** Smallest number of meals that keeps a meal of concentrate under the cap, at the top of the range. */
  concentrateMealsNeeded: number;
  mealConcentrateLb: Range;
  mealForageLb: Range;
  waterGal: Range;
  saltOz: Range;
  meals: number;
  notes: string[];
  warnings: string[];
} | { ok: false; error: string };

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

export function ration(i: RationInput): Ration {
  const w = Number(i.weightLb);
  if (!Number.isFinite(w) || w <= 0) return { ok: false, error: "Enter the horse's weight." };
  if (w < 100 || w > 3000) return { ok: false, error: "Enter a weight between 100 and 3,000 pounds (45 to 1,360 kg)." };
  if (!(i.work in CONC)) return { ok: false, error: "Pick how hard the horse works." };
  const meals = Math.min(4, Math.max(2, Math.round(i.meals ?? 2)));
  const f = FORAGE[i.work], c = CONC[i.work], wa = WATER[i.work];
  const forage = { low: r1((w * f[0]) / 100), high: r1((w * f[1]) / 100) };
  const conc = { low: r2((w * c[0]) / 100), high: r2((w * c[1]) / 100) };
  const heat = i.hot ? 1.5 : 1;
  const water = { low: r1((w / 100) * wa[0] * heat), high: r1((w / 100) * wa[1] * heat) };
  const cap = (w * MEAL_CAP_PCT) / 100;
  const concentrateMealsNeeded = Math.max(1, Math.ceil(conc.high / cap - 1e-9));
  const notes: string[] = [
    "Forage is hay, pasture or hay cubes. A horse should never be without forage for long stretches: small, frequent meals suit the gut.",
    `Weigh your hay. A flake is only a rough guide (about ${HAY_FLAKE_LB} lb here) and bales vary a lot.`,
    "These are as-fed pounds. Good hay is about 90 percent dry matter; pasture is much wetter, so pasture counts for less by weight.",
    "Start at the middle of the range, then adjust by the horse: body condition, energy and manure, not the chart.",
    "Change feed over 7 to 10 days. Feed concentrate by weight, not by the scoop.",
  ];
  if (i.work === "maintenance") notes.push("A horse at rest on good hay or pasture often needs no concentrate. A ration balancer gives vitamins and minerals in a small serving.");
  if (i.hot) notes.push("Water is raised 50 percent for hot weather. Give plain salt or an electrolyte if the horse sweats a lot.");
  const warnings: string[] = [];
  if (concentrateMealsNeeded > meals) warnings.push(`At the top of this range, concentrate would be over ${r1(cap)} lb in one meal. Feed it in ${concentrateMealsNeeded} meals or more, or ask your vet or an equine nutritionist about adding fat or beet pulp for calories instead.`);
  if (w < 600) warnings.push("Ponies and minis are often easy keepers and can get fat or founder on rich feed. Start at the low end and watch body condition.");
  warnings.push("Foals, mares in foal or milk, seniors that struggle to keep weight, and horses with laminitis, insulin resistance, Cushing's, ulcers or kidney or liver disease need a plan from your vet.");
  return {
    ok: true, weightLb: w, forageLb: forage,
    forageFlakes: { low: r1(forage.low / HAY_FLAKE_LB), high: r1(forage.high / HAY_FLAKE_LB) },
    concentrateLb: conc, concentrateMealsNeeded,
    mealConcentrateLb: { low: r2(conc.low / meals), high: r2(conc.high / meals) },
    mealForageLb: { low: r1(forage.low / meals), high: r1(forage.high / meals) },
    waterGal: water,
    saltOz: { low: 1, high: i.work === "maintenance" || i.work === "light" ? 2 : 3 },
    meals, notes, warnings,
  };
}

/** Where a number sits in a range: 0 = low end, 0.5 = middle, 1 = high end. */
export const pick = (r: Range, at: number) => r.low + (r.high - r.low) * at;

/** What to save as a feed plan: one hay item and one concentrate item per meal, at the chosen point in the range. */
export function planItems(r: Extract<Ration, { ok: true }>, at = 0.5): { kind: "hay" | "grain"; product: string; amount: number; unit: string }[] {
  const items: { kind: "hay" | "grain"; product: string; amount: number; unit: string }[] = [];
  const hay = r2(pick(r.mealForageLb, at));
  if (hay > 0) items.push({ kind: "hay", product: "Hay", amount: hay, unit: "lb" });
  const grain = r2(pick(r.mealConcentrateLb, at));
  if (grain > 0) items.push({ kind: "grain", product: "Concentrate", amount: grain, unit: "lb" });
  return items;
}

export const RATION_SOURCES = [
  { label: "University of Minnesota Extension: Ten things to know about feeding the mature horse", href: "https://extension.umn.edu/horse-nutrition/ten-things-you-should-know-about-feeding-mature-horse" },
  { label: "University of Nebraska Extension: Feeding the horse (G1781)", href: "https://extensionpubs.unl.edu/publication/g1781/2007/html/view" },
  { label: "University of Georgia Extension: Horse feeding bulletins (B 1355, B 1356)", href: "https://fieldreport.caes.uga.edu/publications/B1355/" },
] as const;
