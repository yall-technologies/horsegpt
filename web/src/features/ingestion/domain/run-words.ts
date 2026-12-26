/** The only job that has code behind it. It runs every hour. */
export const RULE_PAGES_SLUG = "rulebook_watch";

const EXIT_WORDS: Record<string, string> = { worked: "Worked", timeout: "Timed out", "no-work": "Nothing to do", killed: "Stopped" };

export function exitWords(exit: string): string {
  return EXIT_WORDS[exit] ?? "Not known";
}

/** A run that got an answer but saved no page still counts as not working. */
export function runWords(exit: string, status: string): string {
  return status === "failed" && exit === "worked" ? "Did not work" : exitWords(exit);
}
