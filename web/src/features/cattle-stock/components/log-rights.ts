import "server-only";
import { rightsTo, type Rights } from "../data/barns";
import type { Animal, StockBarn } from "../domain/types";

/** The animals this member has one right over. Asked once for each owner and barn, not once for each animal. */
export async function withRight(animals: Animal[], barns: StockBarn[], need: keyof Rights): Promise<Animal[]> {
  const key = (a: Animal) => `${a.owner_id} ${a.barn_id}`;
  const pairs = new Map(animals.map((a) => [key(a), a]));
  const held = new Map(await Promise.all([...pairs].map(async ([k, a]) => [k, (await rightsTo(a, barns))[need]] as const)));
  return animals.filter((a) => held.get(key(a)));
}
