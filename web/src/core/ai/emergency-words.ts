// Which questions sound like a horse in trouble right now. The words are the Admin setting ai_emergency_words.
import { plainWords } from "./plain-words.ts";

/** "is colicking, tiene cólico" -> the phrases, ready to look for. */
export const emergencyPhrases = (setting: string): string[] => setting.split(",").map(plainWords).filter((p) => p.trim());

export function isHorseEmergency(question: string, phrases: readonly string[]): boolean {
  const said = plainWords(question);
  return phrases.some((p) => said.includes(p));
}
