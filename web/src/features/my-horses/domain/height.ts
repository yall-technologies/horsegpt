import { CM_PER_INCH, handsToInches, type HeightUnit } from "../../../../lib/units.ts";
import { HEIGHT } from "../config/limits.ts";

export type HorseHeight = { id: string; inches: number; measured_on: string };

/** Reads a typed height, in hands ("15.2") or centimeters ("157"), as inches. null: not a height a horse can have. */
export function readHeight(typed: string, unit: HeightUnit): number | null {
  const text = typed.trim().replace(/\s*(hh|hands|cm)$/i, "");
  const inches = unit === "cm" ? Number((Number(text) / CM_PER_INCH).toFixed(HEIGHT.shownDecimals)) : handsToInches(text);
  return inches && inches >= HEIGHT.least && inches <= HEIGHT.most ? inches : null;
}
