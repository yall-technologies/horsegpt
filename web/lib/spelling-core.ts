// Shown when a search found names spelled close to the typed words, not one corrected spelling.
export const CLOSE_SPELLINGS = "close spellings";

export type Spelled<T> = { found: T; spelling: string | null };
export const SHORTEST_GUESS = 3; // letters: fewer say too little to guess from

/** Runs a search. If it finds nothing, tries the close spellings in order and says which one it used. */
export async function withSpelling<T>(q: string, search: (q: string) => Promise<T>, isEmpty: (found: T) => boolean, suggest: (q: string) => Promise<string[]>): Promise<Spelled<T>> {
  const first = await search(q);
  if (q.trim().length < SHORTEST_GUESS || !isEmpty(first)) return { found: first, spelling: null };
  for (const spelling of await suggest(q)) {
    const found = await search(spelling);
    if (!isEmpty(found)) return { found, spelling };
  }
  return { found: first, spelling: null };
}
