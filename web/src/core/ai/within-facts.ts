import type { AnswerEvent } from "./answer-event.ts";
import type { CheckRules } from "./check-rules.ts";
import { numberInWords } from "./number-in-words.ts";
import { plain } from "./words-in.ts";

// A web page may say a horse can stand in a trailer for 24 hours, and an AI may repeat it. Where vet schools gave the hours,
// an answer gives no others: the software takes the sentence out, whatever the AI made of its instructions.
const LAST_IN_WORDS = 99;
const IN_WORDS = new Map(Array.from({ length: LAST_IN_WORDS + 1 }, (_, n) => [numberInWords(n), n] as const));
const PIECES = /(?<=[.!?;])\s+/;
const LETTER = /\p{L}/u;
const BETWEEN = new Set(["to", "or", "and"]); // "3 to 4 hours"

const singular = (word: string) => word.replace(/s$/, "");
const listed = (setting: string) => setting.split(",").map((w) => plain(w).join(" ")).filter(Boolean);

/** The words of a text, with every number as a number: "twenty-four hours" and "24 hours" read the same. */
function readNumbers(text: string): (string | number)[] {
  const words = plain(text), out: (string | number)[] = [];
  for (let i = 0; i < words.length; i++) {
    const two = IN_WORDS.get(`${words[i]} ${words[i + 1]}`), one = IN_WORDS.get(words[i]!);
    if (two !== undefined) { out.push(two); i++; } else out.push(one ?? (/^\d+$/.test(words[i]!) ? Number(words[i]) : words[i]!));
  }
  return out;
}

/** The numbers that stand right before one of the units, both ends of a range included. */
function amounts(text: string, units: ReadonlySet<string>): number[] {
  const words = readNumbers(text);
  return words.flatMap((word, at) => {
    if (typeof word === "number" || !units.has(singular(word))) return [];
    const [last, before, further] = words.slice(0, at).reverse(), from = typeof before === "string" && BETWEEN.has(before) ? further : before;
    return typeof last !== "number" ? [] : typeof from === "number" ? [from, last] : [last];
  });
}

/** The answer without the sentences that give hours the facts don't. Hours from the question may be named, and a sentence
 *  Admin says always stays, such as when to call the vet, is kept. "Vets say 24 hours is fine" is not one of those. */
export function withinFacts(answer: string, facts: string, question: string, rules: Pick<CheckRules, "careUnits" | "careKeep">): string {
  const units = new Set(listed(rules.careUnits).map(singular)), keep = listed(rules.careKeep);
  const known = new Set([...amounts(facts, units), ...amounts(question, units)]);
  if (!known.size) return answer; // the facts give no hours: there is nothing to hold the answer to
  const stays = (piece: string) => amounts(piece, units).every((n) => known.has(n)) || keep.some((w) => ` ${plain(piece).join(" ")} `.includes(` ${w} `));
  return answer.split("\n").flatMap((line) => {
    const pieces = line.split(PIECES), kept = pieces.filter(stays);
    if (kept.length === pieces.length) return [line];
    return kept.some((piece) => LETTER.test(piece)) ? [kept.join(" ")] : [];
  }).join("\n").trim();
}

/** Passes an answer on, and at its end writes it once more when it gave hours the facts don't. */
export async function* heldToFacts(parts: AsyncGenerator<AnswerEvent>, facts: string, question: string, rules: Pick<CheckRules, "careUnits" | "careKeep">, trace: string[]): AsyncGenerator<AnswerEvent> {
  let screen = "";
  for await (const ev of parts) {
    if (ev.type === "step") screen = "";
    if (ev.type === "text") screen += ev.text;
    yield ev;
  }
  const held = facts ? withinFacts(screen, facts, question, rules) : screen;
  if (held === screen || held === screen.trim()) return;
  trace.push("care-hours:taken-out");
  yield { type: "step" };
  if (held) yield { type: "text", text: held };
}
