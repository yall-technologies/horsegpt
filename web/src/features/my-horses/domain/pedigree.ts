// Ancestors by path: "S" is the sire, "D" the dam, "DS" the dam's sire. The database writes the same thing as "dam.sire".
import { PEDIGREE } from "../config/limits.ts";

export type Names = Map<string, string>;
export type Relative = { href: string; name: string; year: string | null };
export type Siblings<T> = { full: T[]; dam: T[]; sireOnly: number };
const PATH = /^[SD]+$/;

export const sideOf = (path: string) => path.split("").map((c) => (c === "S" ? "sire" : "dam")).join(".");
export const pathOf = (side: string) => side.split(".").map((x) => (x === "sire" ? "S" : "D")).join("");
/** A registry horse has no page without its name. */
export const recordPage = (id: string, name: string) => `/horses/${encodeURIComponent(id)}?name=${encodeURIComponent(name)}`;
/** Where an ancestor with no record of its own leads: its name's page, or the search while those pages are off. */
export const namedPage = (name: string, on = true) => (on ? `/horses/named/${encodeURIComponent(name)}` : `/horses?q=${encodeURIComponent(name)}`);
export const isPath = (typed: string, most: number) => PATH.test(typed) && typed.length <= most;
/** The generations to show, what was picked held between the smallest tree and Admin's most, and every size on offer. */
export function treeSizes(typed: string | undefined, first: number, most: number): { depth: number; sizes: number[] } {
  const n = Number(typed);
  const depth = Math.min(most, Math.max(PEDIGREE.least, Number.isInteger(n) && n > 0 ? n : first));
  return { depth, sizes: Array.from({ length: Math.max(1, most - PEDIGREE.least + 1) }, (_, i) => PEDIGREE.least + i) };
}
/** Every path of one generation, top to bottom, the way a tree prints. */
export const generation = (n: number): string[] => (n === 0 ? [""] : generation(n - 1).flatMap((p) => [`${p}S`, `${p}D`]));

/** Adds a parent's own ancestors above it. A name already typed on this horse always stays. */
export function graft<T>(into: Map<string, T>, under: string, ancestors: Iterable<[string, T]>, most: number): void {
  for (const [path, a] of ancestors) {
    const full = under + path;
    if (isPath(full, most) && !into.has(full)) into.set(full, a);
  }
}

/** Mother to mother: the dam, her dam, and on, stopping at the first gap. */
export function femaleLine(names: Names): string[] {
  const line: string[] = [];
  for (let path = "D"; names.has(path); path += "D") line.push(names.get(path)!);
  return line;
}

/** Same dam and same sire is a full brother or sister; same dam alone is a half. By the sire alone is only counted: a sire can have thousands. */
export function siblings<T extends { horse_id: string }>(bySire: T[], byDam: T[], self: string): Siblings<T> {
  const mine = (f: T) => f.horse_id !== self;
  const sired = new Set(bySire.map((f) => f.horse_id));
  const dams = new Set(byDam.map((f) => f.horse_id));
  return { full: byDam.filter((f) => mine(f) && sired.has(f.horse_id)), dam: byDam.filter((f) => mine(f) && !sired.has(f.horse_id)),
    sireOnly: bySire.filter((f) => mine(f) && !dams.has(f.horse_id)).length };
}
