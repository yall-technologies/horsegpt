export type PageFacts = { photo: boolean; foaled: boolean; sex: boolean; color: boolean; parents: number; number: boolean; about: boolean };
export type Gap = { key: string; words: string; to: "edit" | "photos" | "pedigree" | "files" | "story" };

const BOTH_PARENTS = 2;

/** What an owner could still add to a horse's page, the most useful first. */
export function pageGaps(f: PageFacts): Gap[] {
  const all: (Gap & { have: boolean })[] = [
    { key: "photo", words: "Add a photo", to: "photos", have: f.photo },
    { key: "foaled", words: "Add the foaling year", to: "edit", have: f.foaled },
    { key: "sex", words: "Say if it’s a mare, gelding or stallion", to: "edit", have: f.sex },
    { key: "color", words: "Add the color", to: "edit", have: f.color },
    { key: "parents", words: "Fill in the sire and dam", to: "pedigree", have: f.parents >= BOTH_PARENTS },
    { key: "number", words: "Add the registration papers", to: "files", have: f.number },
    { key: "about", words: "Write a few words about it", to: "story", have: f.about },
  ];
  return all.filter((g) => !g.have).map(({ key, words, to }) => ({ key, words, to }));
}
