import { taken, tokens, type Span, type Token } from "../words.ts";
import { isNumberWord } from "./number-run.ts";

export type LeftOver = { words: string[]; numbers: string[]; text: string };

// These change what a sentence means, so they are never dropped as filler.
const KEEP = new Set("no not never none without don't didn't doesn't isn't wasn't won't can't cancel".split(" "));
const AMOUNT = new Set(["half", "couple", "twice", "thrice"]);
const POINTING = new Set(["this", "that", "the", "which", "no", "any"]);

/** "One" in "this one" or "one of them" counts nothing. */
const counts = (all: Token[], i: number) => {
  const word = all[i]!.w;
  if (/\d/.test(word) || AMOUNT.has(word)) return true;
  if (!isNumberWord(word)) return false;
  return word !== "one" || (all[i + 1]?.w !== "of" && !POINTING.has(all[i - 1]?.w ?? ""));
};

/** What no reader used. `text` is in the member's own words, without filler at the ends of each stretch. */
export function leftOver(message: string, used: readonly Span[], fillers: readonly string[]): LeftOver {
  const all = tokens(message), skip = new Set(fillers.flatMap((f) => tokens(f).map((t) => t.w)).filter((w) => !KEEP.has(w)));
  const words: string[] = [], numbers: string[] = [], runs: number[][] = [[]];
  all.forEach((token, i) => {
    if (taken(token, used)) return void runs.push([]);
    runs[runs.length - 1]!.push(i);
    const said = message.slice(token.from, token.to);
    if (counts(all, i)) numbers.push(said);
    else if (!skip.has(token.w)) words.push(said);
  });
  const filler = (i: number) => skip.has(all[i]!.w) && !counts(all, i);
  const stretches = runs.flatMap((run) => {
    let first = 0, last = run.length - 1;
    while (first <= last && filler(run[first]!)) first++;
    while (last >= first && filler(run[last]!)) last--;
    if (first > last) return [];
    const lead = /[$#]$/.exec(message.slice(0, all[run[first]!]!.from))?.[0] ?? "";
    return [lead + message.slice(all[run[first]!]!.from, all[run[last]!]!.to)];
  });
  return { words, numbers, text: stretches.join("; ") };
}
