/** Stars, a group, or a saved search. animals holds the horses on it; a saved search has what was typed instead. */
export type HorseList = { id: string; kind: "stars" | "group" | "search"; name: string; find: string | null; animals: string[] };
/** The database's answers about a list, in plain words. */
export function listRefused(message: string, what: "group" | "search"): string {
  if (message.includes("HG_LIMIT")) return what === "group" ? "You have as many groups as you can keep. Remove one first." : "You've saved as many searches as you can keep. Remove one first.";
  if (message.includes("horse_lists_one_name")) return what === "group" ? "You already have a group with that name." : "You already saved that search.";
  return "It didn't save. Check your signal and try again.";
}
