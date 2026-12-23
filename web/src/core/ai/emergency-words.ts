// Which questions sound like a horse in trouble right now. The words are the Admin setting ai_emergency_words.
const plain = (text: string) => ` ${text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[\u2018\u2019]/g, "'").toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ").trim()} `;

/** "is colicking, tiene cólico" -> the phrases, ready to look for. */
export const emergencyPhrases = (setting: string): string[] => setting.split(",").map(plain).filter((p) => p.trim());

export function isHorseEmergency(question: string, phrases: readonly string[]): boolean {
  const said = plain(question);
  return phrases.some((p) => said.includes(p));
}
