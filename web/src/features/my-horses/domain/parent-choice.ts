import { ownRef } from "../../../../lib/horse-ref.ts";
import { TEXT } from "../config/limits.ts";

export type ParentHit = { ref: string; name: string; line: string };
export type ParentPick = { animal: string | null; registry: string | null };
const REGISTRY = /^r:([\w-]{1,40})$/;
const NOT_SIRE = ["mare", "filly"];
const NOT_DAM = ["stallion", "colt", "gelding"];

/** "a:<horse>" is a horse in HorseGPT, "r:<record>" a registry record, and nothing at all is a name with no record. */
export function readPick(ref: string): ParentPick | null {
  if (!ref) return { animal: null, registry: null };
  const animal = ref.startsWith("a:") ? ownRef(ref.slice(2)) : null;
  const registry = REGISTRY.exec(ref)?.[1] ?? null;
  return animal || registry ? { animal, registry } : null;
}

type Facts = { id: string; sex: string | null; foal_year: number | null };
/** Why this horse can't be that parent, or null when it can. */
export function cannotBe(side: "S" | "D", child: Facts, parent: Facts): string | null {
  if (child.id === parent.id) return "A horse can't be its own parent.";
  if (parent.sex && (side === "S" ? NOT_SIRE : NOT_DAM).includes(parent.sex)) return side === "S" ? "That horse is a mare or filly, so it can't be the sire." : "That horse is a stallion, colt or gelding, so it can't be the dam.";
  if (child.foal_year && parent.foal_year && parent.foal_year >= child.foal_year) return "That horse was foaled the same year or later, so it can't be the parent.";
  return null;
}
export const cleanName = (typed: string) => typed.replace(/\s+/g, " ").trim().slice(0, TEXT.name);
