// Matching the member's words to a show's or a class's own name. Pure, so the loader ranks shows the same way.
import { tokens, taken, type Span } from "../../../../../../core/ai/guided/index.ts";
import type { OpenShow } from "../types.ts";

// Words many shows share: they help tell two apart but never pick one alone.
const COMMON = new Set(("the of at in on and a an show shows barrel barrels race races event events jackpot rodeo series arena horse club county center park "
  // A class word or a day word in a show's name never picks the show by itself.
  + "open youth senior novice poles 1d 2d 3d 4d 5d night day weekend sunday monday tuesday wednesday thursday friday saturday").split(" "));
const SHORTEST_PLACE = 3;

export type Matched<T> = { row: T; spans: Span[]; strong: number; weak: number; whole: boolean; run: boolean };

export const stem = (word: string): string => word.replace(/'s$/, "").replace(/(?<=[a-z]{3})s$/, "");

/** How much of one name the free words of a message hold. `run` = two of its words said side by side. */
export function match<T>(message: string, row: T, name: string, place: string, used: readonly Span[]): Matched<T> {
  const own = tokens(name).map((t) => stem(t.w));
  const known = new Set([...own, ...tokens(place).map((t) => stem(t.w)).filter((w) => w.length >= SHORTEST_PLACE)]);
  const said = tokens(message).map((t) => ({ ...t, w: stem(t.w) }));
  const hits = said.filter((t) => known.has(t.w) && !taken(t, used));
  const words = new Set(hits.map((t) => t.w));
  const strong = [...words].filter((w) => !COMMON.has(w)).length;
  const run = said.some((t, i) => {
    const next = said[i + 1];
    return !!next && hits.includes(t) && hits.includes(next) && (!COMMON.has(t.w) || !COMMON.has(next.w));
  });
  return { row, spans: hits.map(({ from, to }) => ({ from, to })), strong, weak: words.size - strong, whole: own.every((w) => words.has(w)), run };
}

/** The best matches: most telling words, then most shared words, then a name said in full. */
export function best<T>(all: Matched<T>[]): Matched<T>[] {
  const score = (m: Matched<T>) => [m.strong, m.weak, m.whole ? 1 : 0];
  const beats = (a: number[], b: number[]) => a.findIndex((n, i) => n !== b[i]);
  let top: Matched<T>[] = [];
  for (const one of all) {
    const at = top.length ? beats(score(one), score(top[0]!)) : 0;
    if (!top.length || (at >= 0 && score(one)[at]! > score(top[0]!)[at]!)) top = [one];
    else if (at < 0) top.push(one);
  }
  return top;
}

export const matchShow = (message: string, show: OpenShow, used: readonly Span[] = []): Matched<OpenShow> => match(message, show, show.name, show.place, used);
