// Trailer and tow check: everything behind the truck must stay under the truck's towing rating (and the hitch's). The part that sits on the
// truck counts against its payload. The percents are Admin settings.
import { TOOLS_DEFAULTS, type Hitch, type ToolsRules } from "../config/tools-defaults.ts";
import { pctOf, positive } from "./shared.ts";

export const WATER_LB_PER_GAL = 8.34;
export type TrailerLoad = { horses: number[]; trailerLb: number; tackLb: number; waterGal: number; otherLb: number; towRatingLb: number; hitch: Hitch };
const orZero = (v: number) => (positive(v) ? v : 0);

export function trailerCheck(i: TrailerLoad, tow: ToolsRules["tow"] = TOOLS_DEFAULTS.tow) {
  if (!positive(i.towRatingLb) || !(i.trailerLb >= 0)) return null;
  const horsesLb = i.horses.map(orZero).reduce((a, b) => a + b, 0);
  const waterLb = orZero(i.waterGal) * WATER_LB_PER_GAL;
  const total = horsesLb + i.trailerLb + orZero(i.tackLb) + waterLb + orZero(i.otherLb);
  const pctOfRating = (total / i.towRatingLb) * 100;
  const share = tow[i.hitch];
  const status: "over" | "tight" | "ok" = total > i.towRatingLb ? "over" : pctOfRating >= tow.tightPct ? "tight" : "ok";
  return { total, horsesLb, waterLb, spare: i.towRatingLb - total, pctOfRating, status, tongueLow: pctOf(total, share.low), tongueHigh: pctOf(total, share.high) };
}
