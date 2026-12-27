// Hay, water and dewormer by body weight. Pure, unit-tested. The percents and ranges come from the Admin settings (config/tools-settings).
import { TOOLS_DEFAULTS, type ToolsRules, type WaterLoad } from "../config/tools-defaults.ts";
import { isHorseWeight, pctOf, positive } from "./shared.ts";

const HAY_PCT = { min: 0.5, max: 4 };
const THREE_FEEDINGS = 3;
export function feedPerDay(weightLb: number, pct?: number, hay: ToolsRules["hay"] = TOOLS_DEFAULTS.hay) {
  const p = pct ?? hay.usual;
  if (!isHorseWeight(weightLb) || !(p >= HAY_PCT.min && p <= HAY_PCT.max)) return null;
  const chosen = pctOf(weightLb, p);
  return { min: pctOf(weightLb, hay.min), max: pctOf(weightLb, hay.max), chosen, perFeeding2: chosen / 2, perFeeding3: chosen / THREE_FEEDINGS };
}

const LB_PER_TON = 2000;
/** Hay to buy for a herd: pounds a day x days, plus what gets wasted. */
export function hayToBuy(i: { lbPerDay: number; horses: number; days: number; wastePct: number; baleLb: number }) {
  if (![i.lbPerDay, i.horses, i.days].every(positive) || !(i.wastePct >= 0 && i.wastePct < 100)) return null;
  const eaten = i.lbPerDay * i.horses * i.days;
  const lb = eaten / (1 - i.wastePct / 100);
  return { eaten, lb, tons: lb / LB_PER_TON, bales: positive(i.baleLb) ? Math.ceil(lb / i.baleLb) : null };
}

/** US gallons a day for a horse this heavy. */
export function waterGallons(weightLb: number, load: WaterLoad = "rest", water: ToolsRules["water"] = TOOLS_DEFAULTS.water): { low: number; high: number } | null {
  if (!isHorseWeight(weightLb)) return null;
  const r = water[load];
  return { low: pctOf(weightLb, r.low), high: pctOf(weightLb, r.high) };
}

// Paste tubes say "one tube treats up to N lb" with a ring marked in weight steps. Round UP so the horse is never under-dosed
// (under-dosing helps worms become resistant). The product label always wins.
/** The usual marks on a paste tube's plunger, to start the box with. */
export const TUBE_MARK = { lb: 250, kg: 100 };
const TUBE = { step: TUBE_MARK.lb, most: 3000, hair: 1e-9 };
export function dewormerDose(weightLb: number, tubeTreatsLb: number, markStepLb = TUBE.step) {
  if (!isHorseWeight(weightLb) || !positive(tubeTreatsLb) || tubeTreatsLb > TUBE.most) return null;
  const step = positive(markStepLb) ? markStepLb : TUBE.step;
  // Whole tubes first, then the next mark on one more tube. When that mark is past the end of the tube, the whole tube already covers the horse.
  const whole = Math.floor(weightLb / tubeTreatsLb + TUBE.hair);
  const mark = Math.ceil((weightLb - whole * tubeTreatsLb) / step - TUBE.hair) * step;
  const wholeCovers = mark >= tubeTreatsLb - TUBE.hair;
  const fullTubes = wholeCovers ? whole + 1 : whole;
  const ringAt = !wholeCovers && mark > TUBE.hair ? mark : null;
  const setFor = fullTubes * tubeTreatsLb + (ringAt ?? 0);
  return { tubes: fullTubes + (ringAt ? 1 : 0), fullTubes, ringAt, setFor, fraction: setFor / tubeTreatsLb };
}
