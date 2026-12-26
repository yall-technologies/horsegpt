import { plainWords } from "../../../core/ai/plain-words.ts";

const OWNERS = /'s\b|'(?=\s)/g; // "Dusty's shots", "Miss' shoes"
const said = (text: string) => plainWords(plainWords(text).replace(OWNERS, " "));

/** Does the question name one of the member's own horses, by its full name or its barn name, as whole words? */
export function ownHorseNamed(question: string, names: readonly (string | null | undefined)[]): boolean {
  const text = said(question);
  return names.some((name) => Boolean(name?.trim()) && text.includes(said(name ?? "")));
}
