import { need } from "../src/core/data/need.ts";

// ---------------------------------------------------------------- full exam
export type Quad = "ul" | "ur" | "ll" | "lr";
export const QUADS: { key: Quad; label: string }[] = [
  { key: "ul", label: "Upper left (left flank, high)" }, { key: "ur", label: "Upper right (right flank, high)" },
  { key: "ll", label: "Lower left (left flank, low)" }, { key: "lr", label: "Lower right (right flank, low)" },
];
export type Gut = "normal" | "reduced" | "absent" | "increased";
export const GUT_WORDS: Record<Gut, string> = { normal: "Normal gurgles", reduced: "Quieter than usual", absent: "Silent", increased: "Louder or more than usual" };
export type Gums = "pink" | "pale" | "white" | "bright_red" | "dark" | "blue_purple" | "yellow";
export const GUM_WORDS: Record<Gums, string> = { pink: "Pink and moist", pale: "Pale", white: "White or gray", bright_red: "Bright red", dark: "Dark red or brick", blue_purple: "Blue or purple", yellow: "Yellow" };
export type Foot = "lf" | "rf" | "lh" | "rh";
export const FEET: { key: Foot; label: string }[] = [
  { key: "lf", label: "Left front" }, { key: "rf", label: "Right front" }, { key: "lh", label: "Left hind" }, { key: "rh", label: "Right hind" },
];
export type DigitalPulse = "normal" | "strong" | "bounding";
export const DP_WORDS: Record<DigitalPulse, string> = { normal: "Faint or hard to find (normal)", strong: "Easy to find, a bit strong", bounding: "Strong and pounding" };
export type Manure = "normal" | "dry" | "loose" | "none";
export type Appetite = "normal" | "less" | "none";
export type Water = "normal" | "less" | "more" | "none";
export type Attitude = "bright" | "quiet" | "dull" | "depressed";
export const ATTITUDE_WORDS: Record<Attitude, string> = { bright: "Bright and alert", quiet: "A bit quiet", dull: "Dull, not interested", depressed: "Head low, depressed" };

/** What a full exam holds. Saved inside a care record's details as {exam: ...}. */
export type Exam = {
  gut?: Partial<Record<Quad, Gut>>; gums?: Gums; crt?: number; skin?: number;
  dp?: Partial<Record<Foot, DigitalPulse>>; manure?: Manure; eating?: Appetite; water?: Water; attitude?: Attitude;
};

export const pick = <T extends string>(v: unknown, ok: readonly T[]): T | undefined => (typeof v === "string" && (ok as readonly string[]).includes(v) ? (v as T) : undefined);
const GUTS = ["normal", "reduced", "absent", "increased"] as const;
const DPS = ["normal", "strong", "bounding"] as const;

/** Keep only what is valid in an exam (it comes from a form or from old records). Empty fields are dropped. */
export function cleanExam(x: unknown): Exam | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  const e: Exam = {};
  const g = (o.gut ?? {}) as Record<string, unknown>, d = (o.dp ?? {}) as Record<string, unknown>;
  for (const q of QUADS) { const v = pick(g[q.key], GUTS); if (v) (e.gut ??= {})[q.key] = v; }
  for (const f of FEET) { const v = pick(d[f.key], DPS); if (v) (e.dp ??= {})[f.key] = v; }
  const gums = pick(o.gums, ["pink", "pale", "white", "bright_red", "dark", "blue_purple", "yellow"] as const); if (gums) e.gums = gums;
  const crt = num(o.crt); if (crt != null && crt >= 0 && crt <= 20) e.crt = Math.round(crt * 10) / 10;
  const skin = num(o.skin); if (skin != null && skin >= 0 && skin <= 30) e.skin = Math.round(skin * 10) / 10;
  const m = pick(o.manure, ["normal", "dry", "loose", "none"] as const); if (m) e.manure = m;
  const eat = pick(o.eating, ["normal", "less", "none"] as const); if (eat) e.eating = eat;
  const w = pick(o.water, ["normal", "less", "more", "none"] as const); if (w) e.water = w;
  const at = pick(o.attitude, ["bright", "quiet", "dull", "depressed"] as const); if (at) e.attitude = at;
  return Object.keys(e).length ? e : undefined;
}

export type Flag = { level: "watch" | "call"; text: string };

/** Lines from a full exam that are outside what is usual. Thresholds are in VITAL_NUMBER_SOURCES. */
export function examFlags(e: Exam | undefined): Flag[] {
  if (!e) return [];
  const out: Flag[] = [];
  const quiet = QUADS.filter((q) => e.gut?.[q.key] === "absent");
  if (quiet.length) out.push({ level: "call", text: `No gut sounds on the ${quiet.map((q) => (q.label.split(" (")[0] ?? "").toLowerCase()).join(", ")}. Silence is a colic warning sign.` });
  const reduced = QUADS.filter((q) => e.gut?.[q.key] === "reduced" || e.gut?.[q.key] === "increased");
  if (!quiet.length && reduced.length) out.push({ level: "watch", text: "Gut sounds are quieter or louder than usual in at least one spot. Listen again in 15 minutes." });
  if (e.gums && e.gums !== "pink") {
    const shock = e.gums === "white" || e.gums === "blue_purple";
    out.push({ level: shock || e.gums === "dark" || e.gums === "bright_red" ? "call" : "watch",
      text: `${GUM_WORDS[e.gums]} gums. ${shock ? "White, gray, blue or purple gums can mean blood loss or shock." : "Healthy gums are pink and moist."}` });
  }
  if (e.crt != null) {
    if (e.crt > 3) out.push({ level: "call", text: `Gums took ${e.crt} seconds to turn pink again after a press. Over 3 seconds: call your vet.` });
    else if (e.crt > 2) out.push({ level: "watch", text: `Gums took ${e.crt} seconds to turn pink again. Usual is 2 seconds or less.` });
  }
  if (e.skin != null) {
    if (e.skin > 4) out.push({ level: "call", text: `The skin pinch took ${e.skin} seconds to flatten. Over 4 seconds means dehydration.` });
    else if (e.skin > 2) out.push({ level: "watch", text: `The skin pinch took ${e.skin} seconds to flatten. Usual is 2 seconds or less. Offer water and check again.` });
  }
  const bounding = FEET.filter((f) => e.dp?.[f.key] === "bounding");
  if (bounding.length) out.push({ level: "call", text: `Pounding pulse at the ${bounding.map((f) => f.label.toLowerCase()).join(", ")} foot. This can be a sign of foot pain such as laminitis: call your vet.` });
  else if (FEET.some((f) => e.dp?.[f.key] === "strong")) out.push({ level: "watch", text: "A strong pulse at a foot. Check again in an hour and write it down." });
  if (e.manure === "none") out.push({ level: "call", text: "No manure. With belly pain this is a colic warning." });
  else if (e.manure === "dry" || e.manure === "loose") out.push({ level: "watch", text: `Manure is ${e.manure === "dry" ? "dry and hard" : "loose"}.` });
  if (e.eating === "none") out.push({ level: "call", text: "Not eating." });
  else if (e.eating === "less") out.push({ level: "watch", text: "Eating less than usual." });
  if (e.water === "none") out.push({ level: "watch", text: "Not drinking." });
  else if (e.water === "less") out.push({ level: "watch", text: "Drinking less than usual." });
  if (e.attitude === "depressed") out.push({ level: "call", text: "Head low and depressed." });
  else if (e.attitude === "dull" || e.attitude === "quiet") out.push({ level: "watch", text: `Attitude is ${e.attitude === "dull" ? "dull" : "a bit quiet"}.` });
  return out;
}

export const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
};
