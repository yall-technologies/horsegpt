import { HELP_ARTICLES, articleText, matchArticles } from "@core/help";

/** For a question about using the app: the Help page's own words, so the AI never guesses which screen does what.
 *  Admin's instruction "chat.app_help" goes around them. */
export function appHelpFor(question: string): string {
  const found = matchArticles(question, HELP_ARTICLES);
  if (!found.length) return "";
  return found.map((a) => `- ${a.title}: ${articleText(a.body).replace(/\s+/g, " ").trim()}`).join("\n");
}
