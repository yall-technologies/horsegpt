import { BEAR_FOAL_YEAR, STATBOOK_LIMITS } from "../config/statbook-limits.ts";

export type HorseRecord = {
  name: string;
  foalYear: number | null;
  sire: string | null;
  dam: string | null;
  registered: boolean;
  competeYear: number | null;
};

export function biologicalVeto(left: HorseRecord, right: HorseRecord, maxAge: number): string | null {
  if (left.foalYear && right.foalYear && left.foalYear !== right.foalYear) return "impossible_age_span";
  if (left.foalYear && right.competeYear && right.competeYear - left.foalYear > maxAge) return "impossible_age_span";
  if (right.foalYear && left.competeYear && left.competeYear - right.foalYear > maxAge) return "impossible_age_span";
  if (left.sire && right.sire && left.sire.toLowerCase() !== right.sire.toLowerCase()) return "conflicting_sire";
  if (left.dam && right.dam && left.dam.toLowerCase() !== right.dam.toLowerCase()) return "conflicting_dam";
  return null;
}

export function bear1989Bug(left: HorseRecord, right: HorseRecord, maxAge: number): boolean {
  const namedBear = left.name.toLowerCase() === "bear" && right.name.toLowerCase() === "bear";
  const mixedYears = left.foalYear === BEAR_FOAL_YEAR || right.foalYear === BEAR_FOAL_YEAR;
  return namedBear && mixedYears && biologicalVeto(left, right, maxAge) !== null;
}

export function publicBadge(score: number, autoLinkMin: number = STATBOOK_LIMITS.autoLinkMin): "linked" | "suggested" | "held" {
  if (score >= autoLinkMin) return "linked";
  if (score > 0) return "suggested";
  return "held";
}

export function memberFirstOpen(score: number, hoursLeft: number, autoLinkMin: number): boolean {
  return publicBadge(score, autoLinkMin) === "suggested" && hoursLeft > 0;
}
