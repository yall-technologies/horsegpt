// Which of the member's horses a message names, by barn name, registered name or a telling part of it.
import { tokens, whole, type Span, type Token } from "../words.ts";

export type NamedHorse = { id: string; name: string; barnName?: string | null };
export type HorsesFound<H> = { found: (Span & { horse: H })[]; unclear: (Span & { said: string; horses: H[] })[] };

const SHORTEST_PART = 4;
// Names that are also everyday words.
const ORDINARY = ["may", "march", "will", "penny", "second"];
// Of those, the ones an English sentence does not open with unless it is a name.
const NAME_AT_START = new Set(["penny"]);
const SMALL_WORDS = new Set("a an the of in on and or to my is it at for with by no not".split(" "));
const PRONOUNS = new Set("i we you he she they it".split(" "));
const NAME_LEAD = new Set("for to on of with and did does is was".split(" "));

type Alias<H> = { words: string[]; horses: H[] };

const wordsOf = (name: string | null | undefined) => tokens(name ?? "").map((t) => t.w);

/** Every way each horse can be named. Parts of a registered name count only when one horse has them. */
function aliases<H extends NamedHorse>(horses: readonly H[], common: ReadonlySet<string>): Alias<H>[] {
  const out = new Map<string, Alias<H>>();
  const add = (words: string[], horse: H) => {
    const key = words.join(" "), alias = out.get(key) ?? { words, horses: [] };
    if (!alias.horses.includes(horse)) alias.horses.push(horse);
    out.set(key, alias);
  };
  for (const horse of horses) for (const name of [horse.name, horse.barnName]) if (wordsOf(name).length) add(wordsOf(name), horse);
  const holders = (part: string) => horses.filter((h) => [h.name, h.barnName].some((n) => ` ${wordsOf(n).join(" ")} `.includes(` ${part} `)));
  for (const horse of horses) {
    const words = wordsOf(horse.name);
    words.forEach((word, i) => {
      const pair = words.slice(i, i + 2);
      if (pair.length === 2 && pair.some((w) => !SMALL_WORDS.has(w) && !common.has(w)) && holders(pair.join(" ")).length === 1) add(pair, horse);
      if (word.length >= SHORTEST_PART && !common.has(word) && holders(word).length === 1) add([word], horse);
    });
  }
  return [...out.values()].sort((a, b) => b.words.length - a.words.length);
}

/** Does the message's word stand for this word of a name? "Dusty's" and "Dustys" are Dusty. */
const same = (said: string, word: string, loose: boolean) =>
  said === word || said === `${word}'s` || (loose && said === `${word}s`);

/** For a name that is also an everyday word: is it the horse here, plainly not, or hard to tell? */
function everyday(message: string, all: Token[], at: number): "yes" | "no" | "maybe" {
  const token = all[at]!, before = all[at - 1]?.w ?? "", after = all[at + 1]?.w ?? "";
  if (before === "a" || before === "an" || PRONOUNS.has(before) || PRONOUNS.has(after)) return "no";
  if (token.w.endsWith("'s") || NAME_LEAD.has(before)) return "yes";
  const capital = /^\p{Lu}/u.test(message.slice(token.from));
  const opens = !before || /[.!?]\s*$/.test(message.slice(0, token.from));
  return capital && (!opens || NAME_AT_START.has(token.w)) ? "yes" : "maybe";
}

export function horsesIn<H extends NamedHorse>(message: string, horses: readonly H[], common: readonly string[] = []): HorsesFound<H> {
  const plainWords = new Set([...ORDINARY, ...common.flatMap(wordsOf)]);
  const all = tokens(message), out: HorsesFound<H> = { found: [], unclear: [] }, used = new Set<number>();
  const list = aliases(horses, new Set(common.flatMap(wordsOf)));
  // Exact names first, then "Dustys" without its apostrophe.
  for (const size of [...new Set(list.map((a) => a.words.length))]) {
    for (const loose of [false, true]) {
      all.forEach((_, at) => {
        if (!whole(all, at, size) || Array.from({ length: size }, (__, k) => used.has(at + k)).some(Boolean)) return;
        const fits = list.filter((a) => a.words.length === size && a.words.every((w, k) => same(all[at + k]?.w ?? "", w, loose && !plainWords.has(w))));
        if (!fits.length) return;
        const ordinary = size === 1 && plainWords.has(fits[0]!.words[0]!), verdict = ordinary ? everyday(message, all, at) : "yes";
        if (verdict === "no") return;
        for (let k = 0; k < size; k++) used.add(at + k);
        const span = { from: all[at]!.from, to: all[at + size - 1]!.to }, matched = [...new Set(fits.flatMap((a) => a.horses))];
        if (matched.length === 1 && verdict === "yes") out.found.push({ horse: matched[0]!, ...span });
        else out.unclear.push({ said: message.slice(span.from, span.to), horses: matched, ...span });
      });
    }
  }
  out.found.sort((a, b) => a.from - b.from);
  out.unclear.sort((a, b) => a.from - b.from);
  return out;
}
