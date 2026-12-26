import "server-only";
import type { Breeding } from "@/lib/data/breeding-types";
import { linkedChildren } from "./linked-children";

/** Splits breedings into the ones I keep and the ones a linked child asked for or takes at their stallion. */
export async function familyBookings(rows: Breeding[]): Promise<{ mine: Breeding[]; family: Breeding[] }> {
  const { people, horses } = await linkedChildren();
  const theirs = (b: Breeding) => people.includes(b.created_by) || Boolean(b.stallion_animal_id && horses.includes(b.stallion_animal_id));
  return { mine: rows.filter((b) => !theirs(b)), family: rows.filter(theirs) };
}
