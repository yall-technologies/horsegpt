// Groups of horses the member can name at once ("the broodmares"). Pure, so the unit tests and the quick log share it.
export type HorseGroup = { key: string; label: string; ids: string[] };

type Kind = "broodmares" | "mares" | "geldings" | "stallions" | "all";
const LABELS: Record<Kind, string> = { broodmares: "Broodmares", mares: "Mares", geldings: "Geldings", stallions: "Stallions", all: "All horses" };
const SEXES: [Kind, string[]][] = [["mares", ["mare", "filly"]], ["geldings", ["gelding"]], ["stallions", ["stallion", "colt"]]];

// Broodmares come first so "yeguas de cría" is taken before "yeguas". "Mares" is plural only: "the mare" is one horse.
const WORDS: [Kind, RegExp][] = [
  ["broodmares", /\bbrood ?mares?\b|\byeguas? de cr[ií]a\b/gi],
  ["mares", /\bmares\b|\byeguas\b/gi],
  ["geldings", /\bgeldings\b|\bcastrados\b/gi],
  ["stallions", /\bstallions\b|\bstuds\b|\bsementales\b/gi],
  ["all", /\ball (?:of )?(?:(?:the|my|our) )?horses\b|\bevery horse\b|\bwhole barn's horses\b|\btodos (?:(?:los|mis) )?caballos\b/gi],
];

/** keepWhole: the quick log still has to know "the mares" when every horse is a mare. A picker doesn't: "All" covers it. */
export function horseGroups(horses: { id: string; sex: string | null }[], broodmares: string[], keepWhole = false): HorseGroup[] {
  const group = (key: Kind, ids: string[]): HorseGroup => ({ key, label: LABELS[key], ids });
  const brood = group("broodmares", horses.filter((h) => broodmares.includes(h.id)).map((h) => h.id));
  const bySex = SEXES.map(([key, sexes]) => group(key, horses.filter((h) => sexes.includes(h.sex ?? "")).map((h) => h.id)))
    .filter((g) => keepWhole || g.ids.length < horses.length);
  return [brood, ...bySex].filter((g) => g.ids.length > 0);
}

/** The group words in a sentence, and the sentence without them so they are never mistaken for a horse's name. */
export function groupWords(text: string): { keys: Kind[]; rest: string } {
  let rest = text;
  const keys: Kind[] = [];
  for (const [key, re] of WORDS) {
    const next = rest.replace(re, " ");
    if (next !== rest) keys.push(key);
    rest = next;
  }
  return { keys, rest };
}

export const groupNoun = (key: Kind) => (key === "all" ? "horses" : key);

/** The horses a sentence means by its group words. Two groups ("mares and geldings") are taken together. */
export function groupIn(text: string, groups: HorseGroup[], all: string[]): { label: string; ids: string[] } | null {
  const { keys } = groupWords(text);
  if (keys.includes("all")) return all.length ? { label: LABELS.all, ids: all } : null;
  const hit = groups.filter((g) => (keys as string[]).includes(g.key));
  if (!hit.length) return null;
  return { label: hit.map((g) => g.label).join(", "), ids: [...new Set(hit.flatMap((g) => g.ids))] };
}
