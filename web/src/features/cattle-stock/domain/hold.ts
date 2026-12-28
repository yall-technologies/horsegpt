import { holdUntil } from "./ready.ts";
import type { Animal, Care } from "./types.ts";

export type Held = { id: string; tag: string; until: string };
/** The animals whose medicine isn't out yet, with the last day of it. */
export function heldOf(animals: Pick<Animal, "id" | "tag">[], care: Pick<Care, "stock_id" | "hold_until">[], today: string): Held[] {
  return animals.flatMap((a) => { const until = holdUntil(care.filter((c) => c.stock_id === a.id), today); return until ? [{ id: a.id, tag: a.tag, until }] : []; });
}
