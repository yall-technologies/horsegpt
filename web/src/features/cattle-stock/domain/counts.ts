import type { Animal, Herd, Member } from "./types.ts";
import { isHere } from "./words.ts";

/** Head in each herd: the number typed for a herd kept as a count, else its animals still here. */
export function headIn(herds: Herd[], members: Member[], animals: Animal[]): Map<string, number> {
  const here = new Set(animals.filter(isHere).map((a) => a.id)), n = new Map<string, number>();
  for (const m of members) if (here.has(m.stock_id)) n.set(m.herd_id, (n.get(m.herd_id) ?? 0) + 1);
  return new Map(herds.map((h) => [h.id, n.get(h.id) || h.head_only || 0]));
}
/** Open herds with somebody listed in them, for a form's "Everyone in" list. */
export const herdOptions = (herds: Herd[], members: Member[], animals: Animal[]) => {
  const listed = new Set(members.map((m) => m.herd_id)), head = headIn(herds, members, animals);
  return herds.filter((h) => !h.archived_at && listed.has(h.id)).map((h) => ({ id: h.id, name: h.name, head: head.get(h.id) ?? 0 }));
};
