import { articleForAi, matchArticles } from "@core/help";

export type HelpPage = { title: string; body: string; search_words: string };

/** For a question about using the app: the Help page's own words, so the AI never guesses which screen does what.
 *  Admin's instruction "chat.app_help" goes around them. */
export function appHelpFor(question: string, pages: readonly HelpPage[]): string {
  const found = matchArticles(question, pages.map((p) => ({ ...p, words: p.search_words })));
  return found.map((p) => `- ${p.title}: ${articleForAi(p.body).replace(/\s+/g, " ").trim()}`).join("\n");
}
