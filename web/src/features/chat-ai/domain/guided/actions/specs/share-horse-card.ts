import type { Draft } from "../draft.ts";
import { horseName } from "../horse.ts";
import { textField } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";

const FOR_MOST = 80, WEEK = 7;
const PARTS = ["pedigree", "numbers", "papers", "milestones", "results"];
const FOR = /\bfor (?!\d)((?:a|an|the|my) [a-z]+|[a-z][a-z'-]*)/;

function fill(draft: Draft): Args {
  const horse = horseName(draft, true);
  const days = draft.numbers().filter((n) => n.unit === "days" || n.unit === "weeks");
  draft.take(...days);
  if (days.length > 1) draft.ask("extra", "How many days should the card stay open?");
  const length = days[0] ? days[0].value * (days[0].unit === "weeks" ? WEEK : 1) : undefined;
  if (length !== undefined && (!Number.isInteger(length) || length < 1)) draft.ask("extra", "How many days should the card stay open?");
  const parts = PARTS.filter((p) => draft.claimAll(new RegExp(`\\b${p}\\b`)).length);
  const who = draft.claim(FOR)?.part(1)?.text ?? null;
  const card = textField(draft, "for", who, "Who is the card for?", FOR_MOST);
  draft.claimAll(/\b(?:make|create|share|send|set up|card|link|show|shows|showing|include|open)\b/);
  return { horse, for: card, days: length, parts: parts.length ? parts : undefined };
}

export const shareHorseCard: Spec = {
  key: "share_horse_card",
  asks: "Make a horse card link to share",
  words: ["card", "share"],
  gate: (low) => /\bcard\b/.test(low) && /\b(?:make|create|share|send|set up)\b/.test(low) && !/\b(?:credit|debit|gift|report)\b/.test(low),
  fill,
};
