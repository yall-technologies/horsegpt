import { sameTime, shareDay, type Conflict, type Group } from "../../../../lib/barn-map.ts";

export type ApartPair = { id: string; animal_a: string; animal_b: string; reason: string | null };
type Horse = { id: string; name: string; sex: string | null };
const MALES: ReadonlySet<string> = new Set(["stallion", "gelding"]);
const MARES: ReadonlySet<string> = new Set(["mare", "filly"]);

/** Horses that must not meet but are out together, in one group or in two groups that share a field at the same time. */
export function apartWarnings(groups: readonly Group[], horses: readonly Horse[], pairs: readonly ApartPair[], maresApart: boolean): Conflict[] {
  const by = new Map(horses.map((h) => [h.id, h]));
  const name = (id: string) => by.get(id)?.name ?? "A horse";
  const timed = (g: Group) => Boolean(g.outAt && g.inAt);
  // A group with no times could be out at any time that day, so it counts as meeting.
  const meets = (a: Group, b: Group) => a.id === b.id || (Boolean(a.placeId) && a.placeId === b.placeId && shareDay(a, b) && (!timed(a) || !timed(b) || sameTime(a, b)));
  const out: Conflict[] = [];
  for (const p of pairs) {
    const first = groups.find((g) => g.animalIds.includes(p.animal_a) && groups.some((o) => o.animalIds.includes(p.animal_b) && meets(g, o)));
    if (first) out.push({ groupId: first.id, level: "warn", text: `${name(p.animal_a)} and ${name(p.animal_b)} should stay apart but go out together.${p.reason ? ` ${p.reason}` : ""}` });
  }
  if (!maresApart) return out;
  for (const g of groups) {
    const sexes = g.animalIds.map((id) => by.get(id)?.sex ?? "");
    if (sexes.some((s) => MARES.has(s)) && sexes.some((s) => MALES.has(s))) out.push({ groupId: g.id, level: "check", text: `"${g.name}" has mares and males together. This barn keeps them apart.` });
  }
  return out;
}
