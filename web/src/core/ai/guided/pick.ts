import { fillPrompt } from "../fill-prompt.ts";
import { spoken } from "./reply.ts";
import type { GuidedWords, Say } from "./say.ts";

export type Choice = { id: string; text: string };
/** `most`: the most choices allowed. `reply`: the longest answer the AI may give. */
export type PickLimits = { most: number; reply: number };
export type PickInput = { message: string; question: string; choices: readonly Choice[]; none: string };
export type Picked = { id: string } | "none" | "unsure";

/** A line of the list. The "none of these" line has no id. */
type Line = { id: string | null; text: string };
type Vote = { id: string | null; at: number } | null;

const NUMBERS = /(?<![\p{L}\p{N}.,-])\d+(?![\p{L}\p{N}]|[.,-]\d)/gu;
const ANY_DIGITS = /\d+(?:[.,]\d+)*/g;
const DENIES = /\bnot\b|n't\b|\bneither\b|\bnor\b|\bexcept\b/i;

/** The line the reply names, or null. It must hold one number only, and that number must be on the list. */
function vote(reply: string, lines: readonly Line[], first: number): Vote {
  const said = spoken(reply).replace(/[\u2019]/g, "'");
  const found = new Set(said.match(NUMBERS) ?? []), digits = new Set(said.match(ANY_DIGITS) ?? []);
  if (found.size !== 1 || digits.size !== 1 || DENIES.test(said)) return null;
  const at = Number([...found][0]) - first, line = lines[at];
  return line ? { id: line.id, at } : null;
}

/** Asks which line answers. Each ask gets its own numbers, so an AI that repeats one number never agrees with itself. */
export async function pick(say: Say, input: PickInput, words: GuidedWords, limits: PickLimits): Promise<Picked> {
  const { message, question, choices, none } = input;
  if (choices.length > limits.most) throw new Error(`pick was given ${choices.length} choices, the most is ${limits.most}`);
  if (!choices.length) return "none";
  const system = fillPrompt(words.pick, { question, none });
  const ask = async (lines: readonly Line[], first: number) => {
    const list = lines.map((line, i) => `${first + i}. ${line.text}`).join("\n");
    const reply = await say({ system, prompt: `"""\n${message}\n"""\n\n${question}\n\n${list}`, most: limits.reply });
    return vote(reply, lines, first);
  };
  const nothing: Line = { id: null, text: none }, real: Line[] = choices.map(({ id, text }) => ({ id, text }));
  const turn = Math.ceil(real.length / 2), size = real.length + 1;
  // With one choice the only other order puts "none" first.
  const second = real.length === 1 ? [nothing, ...real] : [...real.slice(turn), ...real.slice(0, turn), nothing];
  const one = await ask([...real, nothing], 1), two = await ask(second, 1 + size);
  const done = (id: string | null): Picked => (id === null ? "none" : { id });
  if (one && two && one.id === two.id) return done(one.id);
  // Two answers on the same line of two different orders: it is picking a place, not reading.
  if (one && two && one.at === two.at) return "unsure";
  const named = new Set([one, two].flatMap((v) => (v && v.id !== null ? [v.id] : [])));
  if (!named.size) return "unsure";
  const three = await ask([...real.filter((line) => named.has(line.id!)).reverse(), nothing], 1 + size + size);
  return three && [one, two].some((v) => v && v.id === three.id) ? done(three.id) : "unsure";
}
