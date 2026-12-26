// Screens of one horse the AI can put a button to, with the words on the button.
export const HORSE_SCREENS = {
  page: ["Open", ""], sell: ["Hand over or sell", "/people/sell"], people: ["People on", "/people"], pedigree: ["Pedigree of", "/pedigree"], share_card: ["Share a card of", "/cards"],
  tag_and_missing: ["Tag and missing alert for", "/safety"], passport: ["Papers of", "/passport"], dna: ["DNA and records of", "/dna"], full_record: ["Full record of", "/record"],
} as const;
export type HorseScreen = keyof typeof HORSE_SCREENS;
export const HORSE_SCREEN_KEYS = Object.keys(HORSE_SCREENS) as [HorseScreen, ...HorseScreen[]];
/** The most dated lines of a horse's story the AI reads at once. */
export const TIMELINE_MOST = 60;
