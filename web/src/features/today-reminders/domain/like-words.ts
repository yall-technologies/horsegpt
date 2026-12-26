const SIGNS = /[%_\\"*,()]/g;

/** What a member typed as a "contains" pattern for a filter. A sign the filter would read as its own matches any one letter instead. Empty: nothing to look for. */
export function likeWords(q: string): string {
  const words = q.replace(/\s+/g, " ").trim();
  return words.replace(SIGNS, "").trim() ? `%${words.replace(SIGNS, "_")}%` : "";
}
