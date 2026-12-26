import { HELP_ARTICLES, articleText, matchArticles } from "@core/help";

/** For a question about using the app: the Help page's own words, so the AI never guesses which screen does what. */
export function appHelpFor(question: string): string {
  const found = matchArticles(question, HELP_ARTICLES);
  if (!found.length) return "";
  const lines = found.map((a) => `- ${a.title}: ${articleText(a.body).replace(/\s+/g, " ").trim()}`);
  return `\nHorseGPT Help pages that may fit this question:\n${lines.join("\n")}\nIf the member asks how to do something in the app, answer from these words only: use the screen and button names exactly as written, and never name a screen that isn't here. If the question is about something else, ignore them.`;
}
