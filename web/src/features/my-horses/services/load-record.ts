import "server-only";
import { fmtDay } from "@/lib/care-dates";
import { loadNumbers } from "@/lib/data/horse-numbers";
import { getHorse, type HorseRecord } from "@/lib/data/horses";
import { getUnits } from "@/lib/data/riding";
import { formatHeight } from "@/lib/units";
import { storyOrder, type StoryItem } from "../domain/story";
import { loadIdentity } from "./load-identity";
import { loadStory } from "./load-story";

export type HorseFullRecord = { horse: HorseRecord; facts: [string, string | null][]; items: StoryItem[]; failed: boolean };

/** Everything written down about one horse, for the printed and the downloaded copy. */
export async function loadRecord(ref: string, animalId: string): Promise<HorseFullRecord | null> {
  const { horse } = await getHorse(ref);
  if (!horse) return null;
  const [story, numbers, identity, units] = await Promise.all([loadStory(animalId, { ref, name: horse.callName || horse.name, foaled: horse.foaled }), loadNumbers(animalId), loadIdentity(animalId), getUnits()]);
  const height = identity.heights[0];
  return { horse, items: storyOrder(story.items, "all"), failed: story.failed || identity.failed || numbers.state === "error",
    facts: [["Registered name", horse.name], ["Barn name", horse.callName], ["Breed", horse.breed], ["Sex", horse.sex], ["Color", horse.color], ["Foaled", horse.foaled ? fmtDay(horse.foaled) : null],
      ["Height", height ? formatHeight(height.inches, units.height) : null], ["Sire", horse.sire], ["Dam", horse.dam], ["Markings", horse.markings ?? null],
      ...numbers.rows.map((n): [string, string] => [n.registry ? `${n.kind.replace(/_/g, " ")} (${n.registry})` : n.kind.replace(/_/g, " "), n.value])] };
}
