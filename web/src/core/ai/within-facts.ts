import { amounts, measured, readNumbers, singular, type Read } from "./amounts.ts";
import type { AnswerEvent } from "./answer-event.ts";
import type { CheckRules } from "./check-rules.ts";
import { plain } from "./words-in.ts";

// A web page may say a horse can stand in a trailer for 24 hours, and an AI may repeat it. Where vet schools gave the time,
// an answer gives no other: the software takes the sentence out, whatever the AI made of its instructions.
const PIECES = /(?<=[.!?;])\s+/;
const SENTENCES = /(?<=[.!?;])\s+|\\n|\n/;
const NOT_SHORT = ["isn t", "aren t", "wasn t", "don t"]; // "isn't", as plain words
const LETTER = /\p{L}/u;
/** How many minutes each is, so "90 minutes" and "1.5 hours" are the same time. */
const HOUR = 60, DAY = 1440, DAYS_A_WEEK = 7, DAYS_A_MONTH = 30;
const MINUTES: Record<string, number> = { minute: 1, min: 1, hour: HOUR, hr: HOUR, day: DAY, week: DAYS_A_WEEK * DAY, month: DAYS_A_MONTH * DAY };
const SHORT: Record<string, string> = { min: "minute", hr: "hour", milligram: "mg", microgram: "mcg", gram: "g", milliliter: "ml", cc: "ml" };

const listed = (setting: string) => setting.split(",").map((w) => plain(w).join(" ")).filter(Boolean);
const unitsOf = (setting: string) => new Set(listed(setting).map(singular));
const sameUnit = (unit: string) => SHORT[unit] ?? unit;
/** One amount as text, times in minutes: what two ways to say the same thing have in common. */
const key = ({ value, unit }: { value: number; unit: string }) => (MINUTES[unit] ? `${value * MINUTES[unit]!} minutes` : `${value} ${sameUnit(unit)}`);

export type HeldRules = Pick<CheckRules, "careUnits" | "careKeep" | "careDoses" | "careIndexes" | "careFine" | "keepWords" | "notWords" | "nearWords" | "notMatched">;
/** The facts from vet schools ("" when the question brought none), the question, and everything else the AI was given. */
export type Behind = { facts: string; question: string; sources: string };

/** What an answer may not say: a time beside the vet schools' own, a dose or a heat index that nothing it was given holds. */
function wrongIn({ facts, question, sources }: Behind, rules: HeldRules): (piece: string) => { any: boolean; amount: boolean } {
  const times = unitsOf(rules.careUnits), doses = unitsOf(rules.careDoses), allTimes = new Set([...times, ...Object.keys(MINUTES)]);
  const factWords = readNumbers(facts), asked = readNumbers(question);
  const own = [...amounts(factWords, allTimes), ...amounts(asked, allTimes)], known = new Set(own.map(key));
  const used = new Set([...amounts(factWords, times), ...amounts(asked, times)].map(({ unit }) => sameUnit(unit))); // the facts give no days: nothing to hold days to
  const behind = [facts, question, sources].flatMap((text) => text.split(SENTENCES)).map(readNumbers);
  const given = new Set(facts ? behind.flatMap((words) => amounts(words, doses)).map(key) : []);
  const indexes = listed(rules.careIndexes).map((name) => name.split(" "));
  const indexed = indexes.map((name) => new Set(behind.flatMap((words) => measured(words, name, rules.nearWords, allTimes))));
  const wrongTime = (words: Read) => amounts(words, times).some((amount) => used.has(sameUnit(amount.unit)) && !known.has(key(amount)));
  const wrongAmount = (words: Read) => (!!facts && amounts(words, doses).some((amount) => !given.has(key(amount))))
    || indexes.some((name, i) => measured(words, name, rules.nearWords, allTimes).some((value) => !indexed[i]!.has(value)));
  return (piece) => { const words = readNumbers(piece), amount = wrongAmount(words); return { amount, any: amount || (!!facts && wrongTime(words)) }; };
}

/** The answer without those sentences. Advice to call the vet is kept, and so is any sentence with a word such as "vet" or
 *  "emergency": losing a warning is worse than a number without a source. The answer then says it could not be matched.
 *  "Vets say 24 hours is fine" warns of nothing, so it goes. */
export function withinFacts(answer: string, behind: Behind, rules: HeldRules): string {
  const wrong = wrongIn(behind, rules), callVet = listed(rules.careKeep), warnings = listed(rules.keepWords), fine = listed(rules.careFine), not = [...listed(rules.notWords), ...NOT_SHORT];
  let unsure = false;
  const stays = (piece: string) => {
    const found = wrong(piece), text = ` ${plain(piece).join(" ")} `, holds = (all: readonly string[]) => all.some((w) => text.includes(` ${w} `));
    if (!found.any) return true;
    const call = holds(callVet);
    if (!call && !(holds(warnings) && (!holds(fine) || holds(not)))) return false;
    if (!call || found.amount) unsure = true;
    return true;
  };
  const held = answer.split("\n").flatMap((line) => {
    const pieces = line.split(PIECES), kept = pieces.filter(stays);
    if (kept.length === pieces.length) return [line];
    return kept.some((piece) => LETTER.test(piece)) ? [kept.join(" ")] : [];
  }).join("\n").trim();
  return unsure && !held.includes(rules.notMatched) ? `${held}\n\n${rules.notMatched}` : held;
}

/** Passes an answer on, and at its end writes it once more when it gave a time, dose or heat index it may not. */
export async function* heldToFacts(parts: AsyncGenerator<AnswerEvent>, behind: () => Behind, rules: HeldRules, trace: string[]): AsyncGenerator<AnswerEvent> {
  let screen = "";
  for await (const ev of parts) {
    if (ev.type === "step") screen = "";
    if (ev.type === "text") screen += ev.text;
    yield ev;
  }
  const held = withinFacts(screen, behind(), rules);
  if (held === screen || held === screen.trim()) return;
  trace.push("care-amounts:taken-out");
  yield { type: "step" };
  if (held) yield { type: "text", text: held };
}
