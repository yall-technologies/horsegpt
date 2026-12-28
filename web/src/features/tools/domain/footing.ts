// Arena footing: volume = length x width x depth, weight = volume x how heavy the material is (an Admin setting, dry sand by default).
import { KG_PER_LB, M_PER_FT } from "../../../../lib/units-system.ts";
import { TOOLS_DEFAULTS } from "../config/tools-defaults.ts";
import { positive } from "./shared.ts";

const FT3_PER_YD3 = 27;
const LB_PER_TON = 2000;
const IN_PER_FT = 12;
const CM_PER_M = 100;
const KG_PER_TONNE = 1000;
const DEEPEST = { inches: 36, cm: 90 };
const cents = (v: number) => Math.round(v * 100) / 100;

export const tonsPerYd3 = (lbFt3: number) => cents((lbFt3 * FT3_PER_YD3) / LB_PER_TON);
export const tonnesPerM3 = (lbFt3: number) => cents((lbFt3 * KG_PER_LB) / (M_PER_FT * M_PER_FT * M_PER_FT) / KG_PER_TONNE);

export function footingUS(lengthFt: number, widthFt: number, depthIn: number, tons = tonsPerYd3(TOOLS_DEFAULTS.sandLbFt3)) {
  if (![lengthFt, widthFt, depthIn, tons].every(positive) || depthIn > DEEPEST.inches) return null;
  const ft3 = lengthFt * widthFt * (depthIn / IN_PER_FT);
  const yd3 = ft3 / FT3_PER_YD3;
  return { ft3, yd3, tons: yd3 * tons };
}
export function footingMetric(lengthM: number, widthM: number, depthCm: number, tonnes = tonnesPerM3(TOOLS_DEFAULTS.sandLbFt3)) {
  if (![lengthM, widthM, depthCm, tonnes].every(positive) || depthCm > DEEPEST.cm) return null;
  const m3 = lengthM * widthM * (depthCm / CM_PER_M);
  return { m3, tonnes: m3 * tonnes };
}
