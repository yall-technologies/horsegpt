/** What the member can see of one horse's shots. "hidden": it's somebody else's horse, so there may be shots they don't share. */
export type Shots = "some" | "none" | "hidden" | "unknown";

type Page = { ids: string[]; full: boolean; failed: boolean };

/** The horses with at least one shot written down. A full page of answers can leave horses out, so those are asked for again. Null when a read failed. */
export async function horsesWithShots(horses: readonly string[], read: (horses: string[]) => Promise<Page>): Promise<Set<string> | null> {
  const found = new Set<string>();
  let left = [...horses];
  while (left.length) {
    const page = await read(left);
    if (page.failed) return null;
    page.ids.forEach((id) => found.add(id));
    const still = left.filter((id) => !found.has(id));
    if (!page.full || still.length === left.length) break;
    left = still;
  }
  return found;
}

export const shotsOf = (horse: string, withShots: ReadonlySet<string> | null, mine: ReadonlySet<string> | null): Shots =>
  !withShots ? "unknown" : withShots.has(horse) ? "some" : !mine ? "unknown" : mine.has(horse) ? "none" : "hidden";

/** What to say when nothing is coming up. Never an all clear: we only know what was written down. */
export function quietWords(shots: Shots | undefined, loaded = true): string {
  if (!loaded || shots === "unknown") return "What's due didn't load";
  if (shots === "none") return "No shots on file";
  if (shots === "hidden") return "No shots that you can see";
  return "Nothing on file is due in the next 30 days";
}
