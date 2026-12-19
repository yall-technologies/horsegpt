// Weight tape (heart girth and body length), Henneke body condition score and cresty neck score.
// Pure maths, no app imports (unit-tested in tests/unit/body-measure.test.mjs). Other screens (vitals) can import these.
//
// Weight: pounds = girth (in) x girth (in) x length (in) / 330 for a mature horse, / 301 for a yearling, / 280 for a weanling
// (the Carroll and Huntington 1988 formula as printed by Oregon State University Extension). In metric, kg = girth (cm)^2 x length (cm) / 11,900 (Ontario OMAFRA).
// The two are the same formula: 11,900 cm cubed per kg is 330 inches cubed per lb.

export type AgeBand = "adult" | "yearling" | "weanling";
export const DIVISOR_LB: Record<AgeBand, number> = { adult: 330, yearling: 301, weanling: 280 };
export const DIVISOR_KG_CM = 11900;
const CM_PER_IN = 2.54;
const LB_PER_KG = 2.2046226218;

export type WeightResult = { ok: true; lb: number; kg: number; girthIn: number; lengthIn: number; notes: string[] } | { ok: false; error: string };

/** Estimated weight from the heart girth and body length. Units "in" or "cm". Foals and miniatures: not supported. */
export function estimateWeight(girth: number, length: number, unit: "in" | "cm", band: AgeBand = "adult"): WeightResult {
  const g = unit === "cm" ? girth / CM_PER_IN : girth;
  const l = unit === "cm" ? length / CM_PER_IN : length;
  if (!Number.isFinite(g) || !Number.isFinite(l) || g <= 0 || l <= 0) return { ok: false, error: "Enter both measurements." };
  if (g < 25 || g > 110) return { ok: false, error: unit === "cm" ? "Heart girth should be between 65 and 280 cm. Measure again, right behind the elbow." : "Heart girth should be between 25 and 110 inches. Measure again, right behind the elbow." };
  if (l < 25 || l > 90) return { ok: false, error: unit === "cm" ? "Body length should be between 65 and 230 cm. Measure from the point of the shoulder to the point of the buttock." : "Body length should be between 25 and 90 inches. Measure from the point of the shoulder to the point of the buttock." };
  const lb = Math.round((g * g * l) / DIVISOR_LB[band]);
  const notes: string[] = [];
  if (band !== "adult") notes.push(`Uses the ${band} divisor (${DIVISOR_LB[band]}), not the adult 330.`);
  if (g < 55) notes.push("A small girth: this may be a pony or a small horse. The formula is built on horses, so treat the answer as rough and use a scale if you can.");
  if (g > 84) notes.push("A large girth: this may be a draft or a draft cross. Tapes and formulas drift for very big horses, so treat the answer as rough.");
  notes.push("Tape accuracy depends on how you hold it and on the horse's breed, age and withers. Measure the same way each time, and watch the trend more than one number.");
  return { ok: true, lb, kg: Math.round((lb / LB_PER_KG) * 10) / 10, girthIn: Math.round(g * 10) / 10, lengthIn: Math.round(l * 10) / 10, notes };
}

export const MEASURE_STEPS = [
  "Stand the horse square on level ground with its head up and neck level.",
  "Heart girth: pass the tape around the body right behind the elbow and over the top of the withers, snug but not tight, and read it after the horse breathes out.",
  "Body length: from the point of the shoulder to the point of the buttock (the pin bone), in a straight line along the side.",
  "Write down both numbers. Measure twice and use the average.",
] as const;

// ------------------------------------------------------------------ Henneke body condition score
export const HENNEKE_AREAS = ["neck", "withers", "shoulder", "ribs", "loin", "tailhead"] as const;
export type HennekeArea = (typeof HENNEKE_AREAS)[number];

/** Plain-words picture of each area at the key scores. In between scores (2, 4, 6, 8) sit between the two neighbors. */
export const HENNEKE: Record<HennekeArea, { label: string; look: string; steps: { score: number; text: string }[] }> = {
  neck: { label: "Neck", look: "Look from the side, then feel the crest.", steps: [
    { score: 1, text: "Bones of the neck stand out; no fat." }, { score: 3, text: "Neck looks thin and sharp where it meets the body." }, { score: 5, text: "Neck blends smoothly into the shoulder." },
    { score: 7, text: "Fat is building along the neck." }, { score: 9, text: "Fat bulges on the neck." } ] },
  withers: { label: "Withers", look: "The ridge between the shoulder blades.", steps: [
    { score: 1, text: "Bones of the withers stand out; no fat." }, { score: 3, text: "Withers look sharp and thin." }, { score: 5, text: "Withers are rounded over the tops of the bones." },
    { score: 7, text: "Fat is filling in along the withers." }, { score: 9, text: "Fat bulges over the withers." } ] },
  shoulder: { label: "Behind the shoulder", look: "The pocket just behind the shoulder blade.", steps: [
    { score: 1, text: "Shoulder bones stand out and the area is hollow." }, { score: 3, text: "Shoulder looks thin, with a visible hollow." }, { score: 5, text: "Shoulder blends smoothly into the body." },
    { score: 7, text: "Fat is building behind the shoulder." }, { score: 9, text: "Fat bulges behind the shoulder." } ] },
  ribs: { label: "Ribs", look: "Run your flat hand over the ribs.", steps: [
    { score: 1, text: "Ribs stick out and show clearly." }, { score: 3, text: "Ribs are easy to see and count; only a thin cover." }, { score: 5, text: "Ribs cannot be seen but are easy to feel." },
    { score: 7, text: "Ribs need firm pressure to feel; fat sits between them." }, { score: 9, text: "Ribs are buried; the fat over them is patchy." } ] },
  loin: { label: "Back and loin", look: "Along the spine from the saddle area to the croup.", steps: [
    { score: 1, text: "Spine bones stick up along the back." }, { score: 3, text: "Fat covers the base of the spine bones, but the tips are easy to feel." }, { score: 5, text: "Back is level; the spine cannot be seen." },
    { score: 7, text: "A slight groove (crease) runs down the back." }, { score: 9, text: "A deep groove runs down the back." } ] },
  tailhead: { label: "Tailhead", look: "Where the tail meets the rump; feel around the pin bones.", steps: [
    { score: 1, text: "Tailhead, pin bones and hip bones stick out." }, { score: 3, text: "Tailhead sticks out, but you cannot see each bone." }, { score: 5, text: "Fat around the tailhead feels slightly spongy." },
    { score: 7, text: "Fat around the tailhead is soft." }, { score: 9, text: "Fat around the tailhead is very soft and bulging." } ] },
};

export type BcsBand = { score: number; name: string; plain: string; tone: "bad" | "warn" | "ok" };
/** The whole-number band name for a score. */
export function bcsName(score: number): string {
  const s = Math.round(score);
  return (["", "Poor", "Very thin", "Thin", "Moderately thin", "Moderate (ideal)", "Moderately fleshy", "Fleshy", "Fat", "Extremely fat"][Math.min(9, Math.max(1, s))] ?? "");
}

/** Average of the area scores (1 to 9), to the nearest half point. null when no area is scored. */
export function bcsFromAreas(scores: Partial<Record<HennekeArea, number>>): { score: number; name: string; plain: string; tone: BcsBand["tone"]; counted: number } | null {
  const v = HENNEKE_AREAS.map((a) => scores[a]).filter((x): x is number => typeof x === "number" && x >= 1 && x <= 9);
  if (!v.length) return null;
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  const score = Math.round(avg * 2) / 2;
  const whole = Math.round(score);
  const tone = whole <= 3 || whole >= 8 ? "bad" : whole === 4 || whole >= 7 ? "warn" : "ok";
  const plain = whole <= 2 ? "Very underweight. Call your vet: this needs a plan."
    : whole === 3 ? "Underweight. More calories, and ask your vet to rule out teeth, worms or illness."
    : whole === 4 ? "A little thin. Add calories slowly and re-score in 2 to 4 weeks."
    : whole === 5 ? "Ideal for most horses."
    : whole === 6 ? "A little covered. Fine for many horses; for an easy keeper, watch it."
    : whole === 7 ? "Overweight. Cut back on calories and add exercise; extra fat raises the risk of laminitis."
    : "Obese. Talk to your vet about a weight-loss plan: extra fat raises the risk of laminitis and insulin resistance.";
  return { score, name: bcsName(whole), plain, tone, counted: v.length };
}

// ------------------------------------------------------------------ Cresty neck score (Carter et al. 2009)
export const CNS: { score: number; text: string }[] = [
  { score: 0, text: "No crest can be seen or felt." },
  { score: 1, text: "No crest can be seen, but a little fat can be felt along the top of the neck." },
  { score: 2, text: "A crest is visible. Fat is spread evenly from the poll to the withers. You can hold it in one hand and bend the neck easily from side to side." },
  { score: 3, text: "The crest is thick, with more fat in the middle than near the poll or withers. It fills your hand and is harder to bend." },
  { score: 4, text: "The crest is large and thickened with hard fat. You cannot hold it in one hand or bend it easily, and there may be creases along the top." },
  { score: 5, text: "The crest is huge and droops to one side." },
];
/** A score of 3 or more is the cut-off linked to a higher risk of laminitis and equine metabolic syndrome. */
export const CNS_RISK_AT = 3;
export function cnsAdvice(score: number): { risk: boolean; plain: string } {
  const s = Math.min(5, Math.max(0, Math.round(score)));
  return s >= CNS_RISK_AT
    ? { risk: true, plain: "A crest this size goes with a higher risk of laminitis and equine metabolic syndrome. Call your vet about a blood test (insulin), and cut sugar and starch (see the feed calculator's sugar check)." }
    : { risk: false, plain: "In the lower-risk range. Re-score every month or two: a crest that is growing is the early sign." };
}

export const BODY_SOURCES = [
  { label: "Oregon State University Extension: weight calculator (heart girth x girth x length / 330, yearling 301, weanling 280)", href: "https://extension.oregonstate.edu/sites/default/files/documents/51006/weightcalculator.pdf", supports: "Weight formula divisors 330, 301, 280 (Carroll and Huntington 1988, Equine Vet J 20:41).", checked: "checked 2026-12-16" },
  { label: "Ontario OMAFRA: Estimating body weight in horses", href: "https://www.ontario.ca/page/estimating-body-weight-horses", supports: "Metric formula (cm x cm x cm / 11,900 = kg); where to measure; tapes do not work well on miniatures and foals.", checked: "checked 2026-12-16" },
  { label: "University of Minnesota Extension: Estimating horse bodyweight", href: "https://extension.umn.edu/horse-health/estimating-horse-bodyweight", supports: "Girth at the third thoracic vertebra; length from the point of the shoulder to the point of the buttock; breed-specific formulas exist.", checked: "checked 2026-12-16" },
  { label: "Henneke DR, Potter GD, Kreider JL, Yeates BF. Relationship between condition score, physical measurements and body fat percentage in mares. Equine Vet J 1983;15:371-372", href: "https://www.blm.gov/sites/default/files/docs/2021-05/PIM2021-007%20att2-%20HennekeBodyScoringChart.pdf", supports: "The 1 to 9 body condition score and its six body areas.", checked: "paper itself could not be opened; link is the BLM Henneke chart, which was opened and confirms the 1 to 9 score; the six areas were confirmed on the University of Maine bulletin" },
  { label: "University of Maine Extension: Body condition scoring for your horse (Bulletin 1010)", href: "https://extension.umaine.edu/publications/1010e/", supports: "Henneke score 1 to 9 across loin, ribs, tailhead, withers, neck and shoulder.", checked: "checked 2026-12-16" },
  { label: "Carter RA, Geor RJ, Staniar WB, Cubitt TA, Harris PA. Apparent adiposity assessed by standardised scoring systems and morphometric measurements in horses and ponies. Vet J 2009;179:204-210", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4347557", supports: "Cresty neck score 0 to 5; 3 or more as the cut-off for higher risk.", checked: "checked 2026-12-16 (score text from the British Horse Society page)" },
  { label: "British Horse Society: Cresty neck score", href: "https://bhs.org.uk/horse-care-and-welfare/health-care-management/horse-health/fat-scoring/cresty-neck-score", supports: "Plain description of each cresty neck score 0 to 5.", checked: "checked 2026-12-16" },
  { label: "Merck Veterinary Manual: Energy requirements of work, with desirable body condition scores", href: "https://www.msdvetmanual.com/multimedia/table/estimated-energy-requirements-of-work-for-light-horses-and-desirable-body-condition-scores", supports: "Ideal scores 4 to 6 by work level (5 to 6 for light to moderate work).", checked: "checked 2026-12-16" },
] as const;
