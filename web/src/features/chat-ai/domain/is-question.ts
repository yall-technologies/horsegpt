import { plain, wordList } from "../../../core/ai/words-in.ts";

/** Admin's word lists: what opens a question, what opens an order, what makes any message an order, and hellos to skip. */
export type QuestionWords = { questionStarts: string; orderStarts: string; orderWords: string; hellos: string };

const longest = (said: string, list: string) =>
  Math.max(0, ...wordList(list).filter((phrase) => `${said} `.startsWith(`${phrase} `)).map((phrase) => phrase.length));

// "How do I split $900 three ways?" wants an answer. "Split $900 three ways" and "Can you remind me to..." want something done.
export function isQuestion(message: string, lists: QuestionWords): boolean {
  const words = plain(message), hellos = wordList(lists.hellos);
  while (words[0] && hellos.includes(words[0])) words.shift();
  const said = words.join(" "), question = longest(said, lists.questionStarts), order = longest(said, lists.orderStarts);
  if (question > order) return true;
  // "Would it be fair to split $900?" is one too. "Could you split $900 with Pat?" and "Remind me to feed?" are not.
  return message.trim().endsWith("?") && !order && !wordList(lists.orderWords).some((phrase) => ` ${said} `.includes(` ${phrase} `));
}
