// The member's message with barn slang, one-slip typos and "i mean" corrections settled, before anything reads it.
import { fold, near, datesIn, numbersIn, horsesIn, spellTimes, type Span, type NamedHorse } from "../pieces/index.ts";
import { CARE_WORDS } from "./care-words.ts";

const SLANG: [RegExp, string][] = [
  [/\b(?:tmrw|tmw|tmrow|2morrow|2moro|tomorow|tommorow|tommorrow)\b/gi, "tomorrow"],
  [/\b(?:tonite|2nite)\b/gi, "tonight"], [/\bnite\b/gi, "night"],
  [/^\s*(?:please )?(?:don'?t|do not) (?:let me )?forget to /i, ""], [/\b2day\b/gi, "today"], [/\bmornin'?(?![a-z])/gi, "morning"],
  [/\bstartin'?(?![a-z])/gi, "starting"], [/\b(?:yest|ystrday|yesterdy)\b/gi, "yesterday"], [/\bw\/ ?/gi, "with "], [/(?<=[a-z0-9] )w(?= [a-z])/g, "with"],
];
// Words worth reading through a typo. The second list is real words that sit one letter from one of them.
const KNOWN = ["wormed", "dewormed", "floated", "trimmed", "farrier", "coggins", "vaccine", "vaccinated", "reminder", "schedule", "reschedule", "vitals", "expense", "banamine", "panacur", "ivermectin"];
const REAL = new Set(["worked", "worded", "remainder", "lessen", "vital", "warmed", "warmer", "warned", "formed", "former", "harrier", "carrier", "farther", "flouted", "trimmer", "bloated", "expanse"]);
const MARKER = /[\s.,;:-]*\b(?:(?:no[, ]+)?(?:sorry[, ]+)?i (?:mean|meant)|no,? sorry|sorry,? no|no,? wait|wait,? no|scratch that|make that|or rather|actually,? no|no,? actually)\b[\s,.:-]*/i;
const OPENS_VERB = /^(?:log|add|save|record|put|set|remind|schedule|book|mark|move|change|update|fix|note|list|report|make)\b/i;

function spelled(message: string, horses: readonly NamedHorse[]): string {
  let out = SLANG.reduce((text, [from, to]) => text.replace(from, to), message);
  const names = new Set(horses.flatMap((h) => fold(`${h.name} ${h.barnName ?? ""}`).split(/[^a-z]+/)));
  out = spellTimes(out, names);
  out = out.replace(/\p{L}+/gu, (word) => {
    const low = word.toLowerCase();
    if (names.has(low) || REAL.has(low)) return word;
    return near(low, KNOWN) ?? word;
  });
  return out;
}

// A care or riding word run into a horse's name: "wormedRanger".
const RUN_ON = "wormed|dewormed|trimmed|floated|vaccinated|shod|rode|gave|loped|fed";
const OF_WEEKDAYS = /\b(?:every week on|each week on|weekly on|on) ((?:sun|mon|tues|wednes|thurs|fri|satur)day)s\b/gi;

/** Names run together with a word, and "pennys" for a name the reader takes for a plain word. */
function named(message: string, horses: readonly NamedHorse[]): string {
  let out = message;
  for (const name of horses.flatMap((h) => [h.name, h.barnName ?? ""]).map((n) => n.trim()).filter((n) => /^[\p{L}]{3,}$/u.test(n))) {
    out = out.replace(new RegExp(`(?<![\\p{L}'])(${RUN_ON})(${name})(?=(?:'?s)?(?![\\p{L}]))`, "giu"), "$1 $2");
    out = out.replace(new RegExp(`(?<![\\p{L}'])(${name})s(?![\\p{L}'])`, "giu"), (whole, own: string) => (horsesIn(whole, horses).found.length ? whole : `${own}'s`));
  }
  return out;
}

const lastOf = (spans: readonly Span[]) => spans[spans.length - 1];
type Swap = { old: Span; upTo: number };

/** The last value in `before` of the same sort as the one that opens `after`, and where that one ends. */
function sameSort(before: string, after: string, today: string, horses: readonly NamedHorse[]): Swap | undefined {
  const care = (text: string) => CARE_WORDS.flatMap((w) => [...fold(text).matchAll(new RegExp(w.pattern.source, "g"))].map((m) => ({ from: m.index, to: m.index + m[0].length }))).sort((a, b) => a.from - b.from);
  const sorts: ((text: string) => Span[])[] = [
    (text) => datesIn(text, today, "future"), (text) => numbersIn(text, datesIn(text, today, "past")), (text) => horsesIn(text, horses).found, care,
  ];
  for (const read of sorts) {
    const opening = read(after).find((s) => s.from === 0), old = opening && lastOf(read(before));
    if (opening && old) return { old, upTo: opening.to };
  }
  return undefined;
}

/** What the member meant after correcting themselves, or null when it can't be told which part to keep. */
function corrected(message: string, today: string, horses: readonly NamedHorse[]): string | null {
  const marker = MARKER.exec(message);
  if (!marker) return message;
  const before = message.slice(0, marker.index), after = message.slice(marker.index + marker[0].length).trim();
  if (!before.trim() || !after) return message;
  // "pick her hooves... i mean pick tucks feet": it starts over from a word already said.
  const first = /^[\p{L}']+/u.exec(after)?.[0];
  const again = first && first.length > 2 ? [...before.matchAll(new RegExp(`(?<![\\p{L}'])${first}(?![\\p{L}'])`, "giu"))].pop() : undefined;
  if (again) return before.slice(0, again.index) + after;
  if (OPENS_VERB.test(after)) return after;
  const value = after.replace(/^(?:a|an|the|on|for)\s+/i, "");
  const swap = sameSort(before, value, today, horses);
  if (!swap || /\bnot\b/i.test(value)) return null;
  // "Friday... i mean Saturday to order hay": the new day goes where the old one was, the rest follows.
  return before.slice(0, swap.old.from) + value.slice(0, swap.upTo) + before.slice(swap.old.to) + value.slice(swap.upTo);
}

export function tidy(message: string, today: string, horses: readonly NamedHorse[]): string | null {
  return corrected(spelled(named(message, horses), horses).replace(OF_WEEKDAYS, "every $1"), today, horses);
}
