import type { Draft } from "../draft.ts";
import { pastRecord } from "../gates.ts";
import { horseName } from "../horse.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";

const NUM = "(\\d+(?:,\\d{3})*(?:\\.\\d+)?)";
const LINK = "(?: (?:of|is|was|at|reads|read))?:? ";
type Reading = { key: string; name: string; least: number; most: number; whole: boolean; patterns: RegExp[] };
const UNIT = "(?: ?(?:lbs?|pounds|bpm|degrees(?: f)?|°f?)(?![a-z]))?";
const before = (words: string) => new RegExp(`\\b(?:${words})${LINK}${NUM}(?![\\d/])${UNIT}`);
const after = (units: string) => new RegExp(`(?<![\\d.,])${NUM} ?(?:${units})(?![a-z])`);

const READINGS: Reading[] = [
  { key: "temp_f", name: "temperature", least: 90, most: 110, whole: false,
    patterns: [before("temp|temperature"), after("degrees(?: f)?|°f?")] },
  { key: "pulse", name: "pulse", least: 10, most: 200, whole: true,
    patterns: [before("pulse|heart rate"), after("bpm")] },
  { key: "resp", name: "breathing rate", least: 4, most: 120, whole: true,
    patterns: [before("resp(?:iration)?(?: rate)?|breathing(?: rate)?|respiratory rate")] },
  { key: "weight_lb", name: "weight", least: 50, most: 3000, whole: false,
    patterns: [before("weighs|weighed|weight|weighed in"), after("lbs?|pounds")] },
  { key: "bcs", name: "body score", least: 1, most: 9, whole: false,
    patterns: [before("body (?:condition )?score|bcs")] },
];
const WORDS = /\b(?:temp|temperature|pulse|heart rate|resp|respiration|breathing|weight|weighs|weighed|body (?:condition )?score|bcs|vitals)\b/;

// "Put her down at 990 lbs" is a weight. "50 lbs of grain" is not the horse's.
const WEIGHED = /^(?!.*\b(?:bales?|bags?|sacks?|hay|grain|feed|paid|spent|bought|cubes)\b).*\b(?:at|is|was|hit|now) \d[\d,.]* ?(?:lbs?|pounds)\b(?! of\b)/;

function valueFor(draft: Draft, reading: Reading): number | undefined {
  const hits = reading.patterns.flatMap((p) => draft.claimAll(p));
  if (!hits.length) return undefined;
  if (hits.length > 1) draft.ask("extra", `I see more than one ${reading.name}. Send me just the one to save.`);
  const value = Number(hits[0]!.part(1)!.low.replaceAll(",", ""));
  const fits = value >= reading.least && value <= reading.most && (!reading.whole || Number.isInteger(value));
  return fits ? value : draft.ask("extra", `${value} doesn't look like a ${reading.name}. Say it again with the right number.`);
}

function fill(draft: Draft): Args {
  const horse = horseName(draft, true);
  const date = dayIn(draft, "past", { question: "What day was that taken?" });
  const args: Args = { horse, date };
  for (const reading of READINGS) args[reading.key] = valueFor(draft, reading);
  draft.claimAll(/\b(?:temp|temperature|pulse|vitals|weight|put|down)\b/);
  if (READINGS.every((r) => args[r.key] === undefined)) draft.ask("extra", "What was the reading? Say it with the number, like \"pulse 40\".");
  return args;
}

export const logVitals: Spec = {
  key: "log_vitals",
  asks: "Save a temperature, pulse, breathing rate, weight or body score",
  words: ["vitals", "temp", "pulse", "weight", "weighs", "body score"],
  gate: (low) => pastRecord(low) && (WORDS.test(low) || WEIGHED.test(low)),
  notes: { key: "note", most: 500 },
  fill,
};
