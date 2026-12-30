import { plain } from "../../../core/ai/words-in.ts";

/** The care topics a question is about. Admin's list has one topic a line: "Taking a pulse = pulse, heart rate". A topic
 *  counts when all words of one of its phrases stand together in the question, with or without a final s. */
export function careTopics(question: string, list: string): string[] {
  const one = (text: string) => ` ${plain(text).map((word) => word.replace(/s$/, "")).join(" ")} `;
  const asked = one(question);
  return list.split("\n").flatMap((line) => {
    const [topic = "", words = ""] = line.split("=").map((part) => part.trim());
    return topic && words.split(",").map(one).some((phrase) => phrase.trim() && asked.includes(phrase)) ? [topic] : [];
  });
}
