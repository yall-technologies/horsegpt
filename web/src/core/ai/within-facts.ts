import { amounts, measured, readNumbers, singular, type Read } from "./amounts.ts";
import type { AnswerEvent } from "./answer-event.ts";
import type { CheckRules } from "./check-rules.ts";
import { plain } from "./words-in.ts";

// A web page may say a horse can stand in a trailer for 24 hours, and an AI may repeat it. Where vet schools gave the time,
// an answer gives no other: the software takes the sentence out, whatever the AI made of its instructions.
const PIECES = /(?<=[.!?])\s+/; // not at a semicolon: half a sentence left alone can say something else
const SENTENCES = /(?<=[.!?;])\s+|\\n|\n/;
const NOT_SHORT = ["isn t", "aren t", "wasn t", "don t", "doesn t"]; // "isn't", as plain words
const LETTER = /\p{L}/u;
const TABLE = "|"; // how a table row starts: nothing is put inside one
/** How many minutes each is, so "90 minutes" and "1.5 hours" are the same time. */
const HOUR = 60, DAY = 1440, DAYS_A_WEEK = 7, DAYS_A_MONTH = 30;
const MINUTES: Record<string, number> = { minute: 1, min: 1, hour: HOUR, hr: HOUR, day: DAY, week: DAYS_A_WEEK * DAY, month: DAYS_A_MONTH * DAY };
const SHORT: Record<string, string> = { min: "minute", hr: "hour", milligram: "mg", microgram: "mcg", gram: "g", milliliter: "ml", cc: "ml" };

const listed = (setting: string) => setting.split(",").map((w) => plain(w).join(" ")).filter(Boolean);
const unitsOf = (setting: string) => new Set(listed(setting).map(singular));
const sameUnit = (unit: string) => SHORT[unit] ?? unit;
/** One amount as text, times in minutes: what two ways to say the same thing have in common. */
const key = ({ value, unit }: { value: number; unit: string }) => (MINUTES[unit] ? `${value * MINUTES[unit]!} minutes` : `${value} ${sameUnit(unit)}`);

export type HeldRules = Pick<CheckRules, "careUnits" | "careKeep" | "careRightAway" | "careDoses" | "careIndexes" | "careFine" | "keepWords" | "notWords" | "nearWords" | "notMatched">;
/** The facts from vet schools ("" when the question brought none), the question, and everything else the AI was given. */
export type Behind = { facts: string; question: string; sources: string };

/** The lines for the topics of these facts where waiting can hurt a horse, from Admin's list: "Colic in a horse = Call a vet." */
const rightAway = (facts: string, list: string) => list.split("\n").flatMap((row) => {
  const at = row.indexOf("="), topic = row.slice(0, at).trim(), line = row.slice(at + 1).trim();
  return at > 0 && topic && line && facts.includes(`- ${topic} |`) ? [line] : [];
});

/** What an answer may not say: a time beside the vet schools' own, a dose or a heat index that nothing it was given holds. */
function wrongIn({ facts, question, sources }: Behind, rules: HeldRules, firm: boolean): (piece: string) => { any: boolean; amount: boolean } {
  const times = unitsOf(rules.careUnits), doses = unitsOf(rules.careDoses), allTimes = new Set([...times, ...Object.keys(MINUTES)]);
  const factWords = readNumbers(facts), asked = readNumbers(question);
  const own = [...amounts(factWords, allTimes), ...amounts(asked, allTimes)], known = new Set(own.map(key));
  const used = new Set([...amounts(factWords, times), ...amounts(asked, times)].map(({ unit }) => sameUnit(unit))); // the facts give no days: nothing to hold days to
  // Where waiting is a danger, every unit is held, and a page that calls temperature plus humidity a heat index proves nothing.
  const heldTo = (unit: string) => firm || used.has(sameUnit(unit));
  const behind = [facts, question, sources].flatMap((text) => text.split(SENTENCES)).map(readNumbers);
  const given = new Set(facts ? behind.flatMap((words) => amounts(words, doses)).map(key) : []);
  const indexes = listed(rules.careIndexes).map((name) => name.split(" "));
  const indexed = indexes.map((name) => new Set((firm ? [facts, question].flatMap((text) => text.split(SENTENCES)).map(readNumbers) : behind).flatMap((words) => measured(words, name, rules.nearWords, allTimes))));
  const wrongTime = (words: Read) => amounts(words, times).some((amount) => heldTo(amount.unit) && !known.has(key(amount)));
  const wrongAmount = (words: Read) => (!!facts && amounts(words, doses).some((amount) => !given.has(key(amount))))
    || indexes.some((name, i) => measured(words, name, rules.nearWords, allTimes).some((value) => !indexed[i]!.has(value)));
  return (piece) => { const words = readNumbers(piece), amount = wrongAmount(words); return { amount, any: amount || (!!facts && wrongTime(words)) }; };
}

/** The answer without those sentences. Advice to call the vet is kept, and so is any sentence with a word such as "vet" or
 *  "emergency": losing a warning is worse than a number without a source. The answer then says it could not be matched.
 *  "Vets say 24 hours is fine" warns of nothing, so it goes. With colic or heat, "call the vet if he is no better after 30
 *  minutes" tells a member to wait, so the line to call right away is put beside it, or at the end when the number went. */
export function withinFacts(answer: string, behind: Behind, rules: HeldRules): string {
  const now = rightAway(behind.facts, rules.careRightAway), wrong = wrongIn(behind, rules, now.length > 0), callVet = listed(rules.careKeep), warnings = listed(rules.keepWords), fine = listed(rules.careFine), not = [...listed(rules.notWords), ...NOT_SHORT];
  let unsure = false, tellNow = false, told = false;
  const judge = (piece: string): "good" | "kept" | "out" => {
    const found = wrong(piece), text = ` ${plain(piece).join(" ")} `, holds = (all: readonly string[]) => all.some((w) => text.includes(` ${w} `));
    if (!found.any) return "good";
    tellNow = now.length > 0;
    // "You don't need to call" calms by itself; "fine" calms unless the sentence says "not fine".
    const calms = holds(fine.filter((w) => not.some((no) => ` ${w} `.includes(` ${no} `)))) || (holds(fine) && !holds(not));
    if (now.length && calms) return "out";
    const call = holds(callVet);
    if (!call && !(holds(warnings) && !calms)) return "out";
    if (!call || found.amount) unsure = true;
    return "kept";
  };
  const held = answer.split("\n").flatMap((line) => {
    const pieces = line.split(PIECES), judged = pieces.map(judge), kept = pieces.filter((_, i) => judged[i] !== "out");
    const warned = tellNow && !told && !line.startsWith(TABLE) ? judged.filter((is) => is !== "out").indexOf("kept") : -1;
    if (warned >= 0) { told = true; kept.splice(warned + 1, 0, ...now); }
    else if (kept.length === pieces.length) return [line];
    return kept.some((piece) => LETTER.test(piece)) ? [kept.join(" ")] : [];
  }).join("\n").trim();
  const after = [...(tellNow && !told ? now : []), ...(unsure ? [rules.notMatched] : [])].filter((line) => !held.includes(line));
  return after.length ? [held, ...after].filter(Boolean).join("\n\n") : held;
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
