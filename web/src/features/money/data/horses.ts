import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { callName, listHorses } from "@/lib/data/care";
import type { Book } from "../domain/book";

export type HorseChoice = { id: string; name: string };
type BarnRow = { animals: { id: string; name: string; barn_name: string | null } | null };

/** Horses the member can put on a line: their own list, plus the ones kept at the barn whose books are open. */
export const horseChoices = cache(async (barnId: string | null): Promise<HorseChoice[]> => {
  const own = (await listHorses()).rows.map((h) => ({ id: h.id, name: callName(h) }));
  if (!barnId) return own;
  const { sb } = await db();
  const r = await loadRows<BarnRow>(sb.from("barn_horses").select("animals(id,name,barn_name)").eq("barn_id", barnId));
  const all = new Map(own.map((h) => [h.id, h]));
  for (const { animals: a } of r.rows) if (a) all.set(a.id, { id: a.id, name: a.barn_name?.trim() || a.name });
  return [...all.values()].sort((a, b) => a.name.localeCompare(b.name));
});

/** Names for every horse in one set of books, also for a person who may only look. */
export async function horseNames(book: Book): Promise<Map<string, string>> {
  const { sb } = await db();
  const r = await loadRows<{ animal_id: string; name: string }>(sb.rpc("money_horse_names", { p_owner: book.ownerId, p_barn: book.barnId }));
  return new Map(r.rows.map((h) => [h.animal_id, h.name]));
}
