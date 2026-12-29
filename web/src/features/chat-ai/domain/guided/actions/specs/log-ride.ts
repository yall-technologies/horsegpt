import type { Draft } from "../draft.ts";
import { money, pastRecord, spending } from "../gates.ts";
import { horseName } from "../horse.ts";
import { exact, replyNumber } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";

const MOST_MINUTES = 1440, HOUR = 60;
// The words for each ride kind in lib/ride-core.ts. A plain "ride" gives way to a more exact word.
const KINDS = [
  { value: "trail", pattern: /\btrail ?rides?\b|\btrail rode\b|\btrail stuff\b|\bon the trails?\b/ },
  { value: "lesson", pattern: /\blessons?\b/ },
  { value: "workout", pattern: /\bwork ?outs?\b|\bworked (?:him|her) out\b/ },
  { value: "pattern", pattern: /\bpattern work\b|\bworked (?:[a-z]+ )?(?:on )?(?:the )?pattern\b|\bon the pattern\b/ },
  { value: "rest", pattern: /\brest day\b/ },
  { value: "fitness", pattern: /\brider fitness\b/ },
  { value: "ride", pattern: /\b(?:ride|rode|riding|hacked|legged up|(?:loped|(?:long[- ])?trotted|galloped|cantered)(?! (?:off|out|away|over|past|up|down|\d)\b))\b/ },
];
// What was worked on. It has its own field.
const WHAT = /\b(?:barrels?|poles|roping|breakaway|cutting|sorting|arena work)\b/;
const HOW: Record<string, number> = { rough: 1, "not great": 2, ok: 3, okay: 3, fine: 3, good: 4, well: 4, great: 5, awesome: 5 };
const WENT = /\b(?:it |we )?(?:went|was|felt|did) (rough|not great|ok|okay|fine|good|well|great|awesome)\b|\b(rough|good|great|awesome) (?=ride\b|lesson\b|workout\b)/;

function kindIn(draft: Draft): string {
  const found = new Set<string>();
  for (const kind of KINDS) if (draft.claimAll(kind.pattern).length) found.add(kind.value);
  if (found.size > 1) found.delete("ride");
  if (found.size > 1) draft.ask("extra", "I see more than one kind of ride. Send them to me one at a time.");
  return [...found][0] ?? draft.ask("extra", "What kind of ride was it, such as a ride, a lesson or a trail ride? Say it again with that.");
}

function fill(draft: Draft): Args {
  if (draft.find(/\b(?:will|going to|gonna|next|tomorrow)\b/).length) draft.ask("extra", "Is that coming up? Ask me to put it on your calendar. I can log it after you ride.");
  const horse = horseName(draft, false);
  const date = dayIn(draft, "past", { question: "What day was the ride?" });
  const went = draft.claim(WENT);
  const kind = kindIn(draft);
  draft.claimAll(/\baround\b(?! (?:the|a|my)\b)/);
  const what = draft.claim(WHAT)?.text;
  const said = draft.numbers().filter((n) => n.unit === "minutes");
  draft.take(...said);
  const given = replyNumber(draft, "minutes");
  if (given === undefined && said.length > 1) draft.ask("minutes", "I see more than one length of time. How many minutes was it?");
  if (given === undefined && said[0]) exact(draft, said[0], "minutes");
  const plainHour = !said.length && draft.claim(/(?<!half )\ban hour\b(?! and\b)/) ? HOUR : undefined;
  const minutes = given ?? said[0]?.value ?? plainHour;
  if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < 1 || minutes > MOST_MINUTES)) draft.ask("minutes", "How many minutes was it?");
  return { kind, horse, date, minutes, what, how_it_went: went ? HOW[(went.part(1) ?? went.part(2))!.low] : undefined };
}

export const logRide: Spec = {
  key: "log_ride",
  asks: "Save a ride, lesson or workout that already happened",
  words: ["ride", "rode", "lesson", "workout", "trail ride"],
  gate: (low) => pastRecord(low) && !spending(low) && !money(low) && KINDS.some((k) => k.pattern.test(low)),
  notes: { key: "notes", most: 1000 },
  horseOptional: true,
  fill,
};
