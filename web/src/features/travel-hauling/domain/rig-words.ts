// The words for a trailer or truck and its upkeep. Plain functions: safe on the server and on the phone.
import { RIG_CHECKS, RIG_TYPES, wordFor } from "../domain/words";
import type { Due } from "../domain/upkeep";

export type RigKind = "trailer" | "truck";
export const KIND_WORDS = { trailer: "Trailer", truck: "Truck" } as const;

const FITS: Record<RigKind, (keyof typeof RIG_TYPES)[]> = {
  trailer: ["bumper_pull", "gooseneck", "stock", "living_quarters", "van", "other"],
  truck: ["pickup", "semi", "van", "other"],
};
export const rigTypesFor = (kind: RigKind) => FITS[kind].map((k) => [k, RIG_TYPES[k]] as const);
export const rigTypeWord = (kind: RigKind, type: string | null | undefined) => wordFor(RIG_TYPES, type) || KIND_WORDS[kind];

export function checkName(c: { kind: string; label: string | null }): string {
  if (c.kind === "other") return c.label || RIG_CHECKS.other;
  return c.label ? `${wordFor(RIG_CHECKS, c.kind)}: ${c.label}` : wordFor(RIG_CHECKS, c.kind);
}

export const DUE_BADGE: Record<Exclude<Due, "none">, { tone: "danger" | "warn" | "ok"; words: string }> = {
  late: { tone: "danger", words: "Late" },
  soon: { tone: "warn", words: "Due soon" },
  ok: { tone: "ok", words: "OK" },
};

export const pounds = (n: number) => `${Math.round(n).toLocaleString("en-US")} lb`;
