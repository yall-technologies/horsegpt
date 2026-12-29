import { fillPrompt } from "../fill-prompt.ts";
import { spoken } from "./reply.ts";
import type { GuidedWords, Say } from "./say.ts";
import { tokens, whole } from "./words.ts";

export type CopyLimits = { reply: number };
/** `what` is what to copy, in one wording or two. */
export type CopyInput = { message: string; what: string | readonly [string, string]; allowWhole?: boolean };
export type Copied = { text: string; from: number; to: number };

const EDGES = /^[\s"'`*\u2018\u2019\u201c\u201d\u00ab\u00bb]+|[\s"'`*.,;:!?\u2018\u2019\u201c\u201d\u00ab\u00bb]+$/g;
const plainly = (text: string) => tokens(text).map((t) => t.w).join(" ");

/** Where the reply stands in the message, as whole words in a row. Null when it doesn't. */
function find(reply: string, input: CopyInput, none: string): Copied | null {
  const said = spoken(reply).replace(EDGES, ""), want = tokens(said).map((t) => t.w), all = tokens(input.message);
  if (!want.length || plainly(said) === plainly(none)) return null;
  if (want.length === all.length && !input.allowWhole) return null;
  const at = all.findIndex((_, i) => whole(all, i, want.length) && want.every((w, k) => all[i + k]?.w === w));
  if (at < 0) return null;
  const from = all[at]!.from, to = all[at + want.length - 1]!.to;
  return { text: input.message.slice(from, to), from, to };
}

/** Asks twice, worded two ways. Both replies must land on the same words of the message. */
export async function copyOut(say: Say, input: CopyInput, words: GuidedWords, limits: CopyLimits): Promise<Copied | null> {
  const [first, second] = typeof input.what === "string" ? [input.what, input.what] : input.what;
  const system = (what: string) => fillPrompt(words.copy, { what, none: words.none });
  const quoted = `"""\n${input.message}\n"""`;
  const one = find(await say({ system: system(first), prompt: `${quoted}\n\n${first}`, most: limits.reply }), input, words.none);
  if (!one) return null;
  const two = find(await say({ system: system(second), prompt: `${second}\n\n${quoted}`, most: limits.reply }), input, words.none);
  return two && plainly(two.text) === plainly(one.text) ? one : null;
}
