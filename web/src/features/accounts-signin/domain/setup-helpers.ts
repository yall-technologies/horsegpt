// Small readers over the setup answers, shared by the questions and the save actions.
import { ALWAYS_ASSOCIATIONS, ASSOCIATIONS_BY_EVENT, LEVELS } from "../config/setup-choices";
import type { Ctx, RoleKey } from "./setup-types";

const BARE_8 = 8;
export const has = (c: Ctx, r: RoleKey) => c.roles.includes(r);
export const a = (c: Ctx, id: string) => c.answers[id];
export const one = (c: Ctx, id: string) => { const v = a(c, id); return Array.isArray(v) ? v[0] : v; };
export const list = (c: Ctx, id: string) => { const v = a(c, id); return Array.isArray(v) ? v : v ? [v] : []; };
export const done = (c: Ctx, id: string) => a(c, id) !== undefined || c.skipped.includes(id);
export const displayName = (c: Ctx) => `${c.firstName} ${c.lastName}`.trim();

export function farmName(c: Ctx): string | null {
  if (!has(c, "farm")) return null;
  const kind = one(c, "F1");
  if (kind === "No name yet") return null;
  return (one(c, "F1n") as string | undefined)?.trim() || null;
}
export const farmOr = (c: Ctx, fallback: string) => farmName(c) ?? fallback;

export function events(c: Ctx): string[] {
  return [...list(c, "R1"), ...list(c, "T2"), ...list(c, "N1")].filter((e) => e !== "Just ride for fun" && e !== "Other (type it)");
}
export const eventsKnown = (c: Ctx) => done(c, "R1") || done(c, "T2");
export const forFun = (c: Ctx) => list(c, "R1").includes("Just ride for fun");

export function associationChips(c: Ctx): string[] {
  const out: string[] = [];
  for (const e of events(c)) for (const x of ASSOCIATIONS_BY_EVENT[e] ?? []) if (!out.includes(x)) out.push(x);
  if (out.length === 0) out.push("NBHA", "WPRA", "AQHA", "PRCA", "Local jackpots");
  return [...out.slice(0, BARE_8), ...ALWAYS_ASSOCIATIONS];
}
export function firstLeveled(c: Ctx): string | null {
  return list(c, "R3").find((x) => LEVELS[x]) ?? null;
}
export function otherLeveled(c: Ctx): string[] {
  const first = firstLeveled(c);
  return list(c, "R3").filter((x) => LEVELS[x] && x !== first);
}
export const horseName = (c: Ctx) => (one(c, "O2a") as string | undefined)?.trim() || "your horse";
export const ownsHorses = (c: Ctx) => has(c, "owner") || ["Mine: add one now", "Mine: add later", "Both"].includes(one(c, "R5") as string);
export const addingHorse = (c: Ctx) => one(c, "O2") === "Yes, add one" || one(c, "R5") === "Mine: add one now";

// Producer setup was 32 taps (design teardown Dec 16). Only offer the sanctioning bodies that match the kinds of
// events picked, and don't ask where events are held when the farm answer already says "Events / arena".
export const SANCTION_BY_KIND: Record<string, string[]> = {
  "Barrel races": ["NBHA", "WPRA"], Rodeos: ["PRCA", "WPRA"], Ropings: ["USTRC"], "Sortings / pennings": ["USTPA"], "Horse shows": ["AQHA"],
};
export function sanctionChips(c: Ctx): string[] {
  const picked = list(c, "P2").flatMap((k) => SANCTION_BY_KIND[k] ?? []);
  const base = picked.length ? [...new Set(picked)] : ["NBHA", "WPRA", "PRCA", "AQHA", "USTPA", "USTRC"];
  return [...base, "Not sanctioned (jackpot)", "Other (type it)"];
}
export const heldAtFarm = (c: Ctx) => has(c, "farm") && Boolean(farmName(c)) && list(c, "F2").includes("Events / arena");
