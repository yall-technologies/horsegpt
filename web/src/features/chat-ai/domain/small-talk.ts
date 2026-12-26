/** "Thanks!" and "good morning" state nothing to look up. Admin sets the opening words and how much may follow them. */
export function isSmallTalk(message: string, words: string, longest: number): boolean {
  const said = message.trim().toLowerCase();
  if (said.includes("?")) return false;
  return words.split(",").map((w) => w.trim().toLowerCase()).filter(Boolean)
    .some((w) => said.startsWith(w) && !/^[\p{L}\d_]/u.test(said.slice(w.length)) && said.length - w.length <= longest);
}
