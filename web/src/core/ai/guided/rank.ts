import { tokens } from "./words.ts";

export type Rankable = { id: string; words: readonly string[] };
export type Ranked = { id: string; score: number };

const SHORTEST_PLURAL = 4;
/** "Dusty's" is "dusty" and "shots" is "shot". Other endings belong in the word lists. */
const simple = (word: string): string => {
  const bare = word.replace(/'s$/, "");
  return bare.length >= SHORTEST_PLURAL && /[^s]s$/.test(bare) ? bare.slice(0, -1) : bare;
};
const simples = (text: string) => tokens(text).map((t) => simple(t.w));

/** Best first. A phrase counts its words squared, so a longer phrase beats a shorter one; each word counts once. */
export function rank(message: string, items: readonly Rankable[]): Ranked[] {
  const said = simples(message);
  const score = (list: readonly string[]) => {
    const used = new Set<number>(), phrases = list.map(simples).filter((p) => p.length).sort((a, b) => b.length - a.length);
    let total = 0;
    for (const phrase of phrases) {
      const at = said.findIndex((_, i) => phrase.every((w, k) => said[i + k] === w && !used.has(i + k)));
      if (at < 0) continue;
      phrase.forEach((_, k) => used.add(at + k));
      total += phrase.length * phrase.length;
    }
    return total;
  };
  return items.map((item) => ({ id: item.id, score: score(item.words) })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
}
