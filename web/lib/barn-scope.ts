// Which horses, stock and lists belong on one barn's screens, for a person with more than one barn (pure, no database).

/** For each horse, the barns it lives at, out of the person's own barns. A horse that lives at none of them isn't in here. */
export type Homes = ReadonlyMap<string, ReadonlySet<string>>;
/** One barn's screens: is this horse here, and does this row (stock, tack, a checklist) belong here? */
export type BarnScope = { barn: string; here: (animalId: string) => boolean; ours: (barnId: string | null) => boolean };

export function homesOf(stays: readonly { animal: string; barn: string | null }[]): Homes {
  const homes = new Map<string, Set<string>>();
  for (const { animal, barn } of stays) if (barn) homes.set(animal, (homes.get(animal) ?? new Set<string>()).add(barn));
  return homes;
}
/** A horse is on a barn's screens when it lives there, or lives at none of the person's barns: a horse is never lost from every screen. */
export function livesHere(homes: Homes, barn: string | null, animalId: string): boolean {
  const at = homes.get(animalId);
  return !barn || !at || at.has(barn);
}
export const scopeOf = (homes: Homes, barn: string): BarnScope => ({
  barn, here: (animalId) => livesHere(homes, barn, animalId), ours: (barnId) => !barnId || barnId === barn,
});

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const BARN_PATHS = /^\/(barn|print\/barn-[a-z]+)(\/|$)/;
/** The barn a barn screen's address names, if any. Whether the person may see that barn is checked where the screen reads it. */
export function barnAsked(path: string, asked: string | null): string | null {
  return asked && BARN_PATHS.test(path) && UUID.test(asked) ? asked : null;
}
