// Blanket advice from the weather and the horse. Pure maths, no app imports (unit-tested in tests/unit/blanket.test.mjs).
// Our own rule of thumb, built on what university extension services publish about a horse's "comfort zone":
// a healthy adult with a full winter coat, dry and out of the wind, is comfortable down to roughly 20 °F,
// and each of these makes a horse need a blanket sooner: clipped, wet, thin, old or very young, no shelter.
// It is guidance, not a rule. The horse in front of you (shivering, sweating, rubbed) always wins.

export type Clip = "none" | "partial" | "full";
export type Condition = "thin" | "good" | "heavy";
export type AgeGroup = "young" | "adult" | "senior";
export type BlanketLevel = "none" | "sheet" | "light" | "medium" | "heavy";

export type BlanketInput = {
  /** The coldest temperature to plan for (tonight's low, or now if colder), in °F. */
  tempF: number;
  windMph?: number | null;
  /** Rain, wet snow or sleet expected. */
  wet?: boolean;
  clipped?: Clip;
  condition?: Condition;
  age?: AgeGroup;
  /** A shed or a good windbreak the horse can get under. Default yes. */
  shelter?: boolean;
  /** Today's high in °F, to warn when the day will be warm. */
  highF?: number | null;
};

export type BlanketAdvice = {
  level: BlanketLevel;
  /** Short answer: "Medium blanket". */
  headline: string;
  /** About how much fill, in plain words and grams. */
  fill: string;
  waterproof: boolean;
  /** The temperature the advice used, with wind chill worked in. */
  feelsF: number;
  /** The temperature this horse is comfortable down to without a blanket. */
  comfortF: number;
  reasons: string[];
  cautions: string[];
};

/** National Weather Service wind chill (valid at or below 50 °F with wind over 3 mph), else the plain temperature. */
export function feelsLike(tempF: number, windMph: number | null | undefined): number {
  const v = windMph ?? 0;
  if (tempF > 50 || v <= 3) return tempF;
  return 35.74 + 0.6215 * tempF - 35.75 * v ** 0.16 + 0.4275 * tempF * v ** 0.16;
}

/** How far below 20 °F the comfort point moves (negative = colder is fine) for this horse. */
export function comfortPoint(i: Pick<BlanketInput, "clipped" | "condition" | "age" | "wet" | "shelter">): { comfortF: number; reasons: string[] } {
  let c = 20;
  const reasons: string[] = ["A healthy adult with a full winter coat is comfortable down to about 20 °F when dry."];
  if (i.clipped === "full") { c += 30; reasons.push("Fully clipped: no winter coat to hold heat, so about 30 degrees sooner."); }
  else if (i.clipped === "partial") { c += 15; reasons.push("Partly clipped: about 15 degrees sooner."); }
  if (i.condition === "thin") { c += 10; reasons.push("Thin horses have less fat and burn less to stay warm: about 10 degrees sooner."); }
  else if (i.condition === "heavy") { c -= 5; reasons.push("A well-covered horse holds heat better: about 5 degrees later."); }
  if (i.age === "young" || i.age === "senior") { c += 10; reasons.push(i.age === "young" ? "Youngsters lose heat faster: about 10 degrees sooner." : "Older horses hold heat less well: about 10 degrees sooner."); }
  if (i.wet) { c += 10; reasons.push("A soaked coat stops insulating: about 10 degrees sooner."); }
  if (i.shelter === false) { c += 5; reasons.push("No shed or windbreak: about 5 degrees sooner."); }
  return { comfortF: c, reasons };
}

const FILL: Record<BlanketLevel, string> = {
  none: "No blanket",
  sheet: "A sheet, no fill (a rain sheet or turnout sheet)",
  light: "About 100 g of fill (a light blanket)",
  medium: "About 200 g of fill (a medium blanket)",
  heavy: "300 g of fill or more (a heavy blanket)",
};
const HEAD: Record<BlanketLevel, string> = {
  none: "No blanket needed", sheet: "Rain sheet", light: "Light blanket", medium: "Medium blanket", heavy: "Heavy blanket",
};

export function blanketAdvice(i: BlanketInput): BlanketAdvice {
  const feelsF = Math.round(feelsLike(i.tempF, i.windMph));
  const { comfortF, reasons } = comfortPoint(i);
  const gap = comfortF - feelsF; // degrees below the comfort point
  let level: BlanketLevel = gap <= 0 ? "none" : gap <= 12 ? "light" : gap <= 25 ? "medium" : "heavy";
  // Wet and not cold enough for fill: a waterproof sheet keeps the coat dry, mostly for clipped, thin, old or young horses.
  if (level === "none" && i.wet && feelsF < comfortF + 20 && (i.clipped !== "none" && i.clipped !== undefined || i.condition === "thin" || i.age !== "adult" && i.age !== undefined)) level = "sheet";
  const waterproof = !!i.wet && level !== "none";
  const cautions: string[] = ["Check under the blanket every day for sweat, rubs and a good fit, and feel the chest or flank to judge warmth: the ears and legs can be cool on a warm horse."];
  if (level !== "none" && i.highF != null && i.highF >= comfortF + 25) cautions.push("It warms up during the day: take the blanket off or swap to a lighter one so the horse doesn't sweat.");
  if (level === "none" && gap > -6) cautions.push("Close to the line: watch for shivering, a tucked tail or a hunched stance, and blanket if you see them.");
  if (feelsF >= 65 && level === "none") cautions.length = 1;
  if (level !== "none" && feelsF > 50) cautions.push("It isn't cold. Only blanket for rain or a clipped horse that is shivering.");
  if (level === "none" && i.condition === "thin") cautions.push("Thin horses do better with extra hay on cold days: hay keeps a horse warm from the inside.");
  return { level, headline: HEAD[level], fill: FILL[level], waterproof, feelsF, comfortF, reasons, cautions };
}

type ForecastLike = { now: { tempF: number | null; windMph: number | null; text: string }; days: { highF: number | null; lowF: number | null; rainPct: number | null; text: string }[] };

/** The weather part of the input, from the forecast the weather page already loads. null when there is no temperature. */
export function weatherInput(f: ForecastLike): Pick<BlanketInput, "tempF" | "windMph" | "wet" | "highF"> | null {
  const next = f.days[0];
  const temps = [f.now.tempF, next?.lowF].filter((x): x is number => x != null);
  if (!temps.length) return null;
  const wetWords = /rain|shower|drizzle|snow|sleet|freezing|storm/i;
  const wet = wetWords.test(f.now.text) || (next ? (next.rainPct ?? 0) >= 50 && wetWords.test(next.text) : false);
  return { tempF: Math.min(...temps), windMph: f.now.windMph, wet, highF: next?.highF ?? f.now.tempF };
}

export const BLANKET_SOURCES = [
  { label: "University of Minnesota Extension: Caring for your horse in the winter", href: "https://extension.umn.edu/agriculture/animals-and-livestock/horse/caring-for-your-horse-in-the-winter" },
  { label: "Utah State University Extension: Caring for horses in cold weather", href: "https://extension.usu.edu/equine/research/caring-for-horses-in-cold-weather" },
  { label: "Penn State Extension: Equine winter wellness tips", href: "https://extension.psu.edu/equine-winter-wellness-tips" },
] as const;
