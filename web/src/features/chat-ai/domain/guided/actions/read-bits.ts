// Small readers the specs share.
import { numbersIn, leftOver, tokens, datesIn, timesIn, type Span } from "../../../../../core/ai/guided/index.ts";
import type { Draft } from "./draft.ts";
import { FILLERS } from "./fillers.ts";

const LAST_WORDS = 2;
const HEDGE_AMOUNT = /(?:\b(?:about|around|roughly|like|almost|nearly|over|under|approximately|at least)|~)\s*$/;

/** One value from a list of words. None gives undefined; two different ones are a question. */
export function coatOf(draft: Draft, colors: { pattern: RegExp; value: string }[], coat: RegExp, question: string): string | undefined {
  const color = oneOf(draft, colors, "color", question);
  const pattern = color ? draft.claim(coat)?.text : undefined;
  return pattern ? `${color} ${pattern.toLowerCase()}` : color;
}

export function oneOf(draft: Draft, list: { pattern: RegExp; value: string }[], field: string, question: string): string | undefined {
  const reply = draft.reply(field);
  if (reply) {
    const said = list.filter((w) => w.pattern.test(reply.low)).map((w) => w.value);
    if (new Set(said).size === 1) {
      for (const w of list) draft.claimAll(w.pattern);
      return said[0];
    }
  }
  const found = new Set<string>();
  for (const word of list) if (draft.claimAll(word.pattern).length) found.add(word.value);
  if (found.size > 1) draft.ask(field, question);
  return [...found][0];
}

/** The number in a reply to "how many?" or "how much?": one number and nothing else. */
export function replyNumber(draft: Draft, field: string): number | undefined {
  const reply = draft.reply(field);
  if (!reply) return undefined;
  const found = numbersIn(reply.message), one = found[0];
  if (!one || found.length > 1 || leftOver(reply.message, found, [...FILLERS, "$", "it", "was"]).words.length) return undefined;
  return one.value;
}

/** A number that is not certain ("about 80") is a question. */
export function exact(draft: Draft, span: Span, field: string): void {
  if (HEDGE_AMOUNT.test(draft.low.slice(0, span.from))) draft.ask(field, `What is the exact number, instead of "${draft.message.slice(0, span.to).split(" ").slice(-LAST_WORDS).join(" ")}"?`);
}

/** The text after a trigger with the used parts cut out. Null unless it is one unbroken stretch. */
export function copiedTitle(draft: Draft, from: number, to = draft.message.length): string | null {
  const EDGE = /^(?:to|about|for|of|that|on|at|by|the|a|an|and|is|my|please|,|:|-|\.)$/i;
  const cuts = [...draft.used].filter((s) => s.to > from && s.from < to).sort((a, b) => a.from - b.from);
  const pieces: Span[] = [];
  let at = from;
  for (const cut of cuts) {
    if (cut.from > at) pieces.push({ from: at, to: cut.from });
    at = Math.max(at, cut.to);
  }
  if (at < to) pieces.push({ from: at, to });
  // Words split only by a day or time ("call the vet tomorrow about the bloodwork") are one title.
  const when = [...datesIn(draft.message, draft.today, "future"), ...timesIn(draft.message)];
  const trimmed = pieces.flatMap((piece) => {
    const words = draft.message.slice(piece.from, piece.to).split(/\s+/).filter(Boolean);
    while (words.length && EDGE.test(words[0]!)) words.shift();
    while (words.length && EDGE.test(words[words.length - 1]!)) words.pop();
    const text = words.join(" ").replace(/^[\s,:;.!-]+|[\s,:;.!-]+$/g, "");
    return tokens(text).length ? [{ ...piece, text }] : [];
  });
  const joined = trimmed.every((piece, i) => {
    const last = trimmed[i - 1];
    return !last || cuts.filter((c) => c.from >= last.to && c.to <= piece.from).every((c) => when.some((w) => w.from < c.to && c.from < w.to));
  });
  if (!trimmed.length || !joined) return null;
  draft.take(...pieces);
  // "about the vet" keeps its "about" when it is joined on.
  return trimmed.map((p, i) => (i ? draft.message.slice(p.from, p.to).trim().replace(/[\s,:;.!-]+$/, "") : p.text)).join(" ");
}

/** A free text field: the copied words, or the member's reply to the question. */
export function textField(draft: Draft, field: string, found: string | null, question: string, most: number): string {
  const said = draft.answers[field]?.trim().replace(/[.!]+$/, "");
  const text = said || found;
  if (!text || text.length > most) return draft.ask(field, question);
  return text;
}
