import type { Draft } from "../draft.ts";
import { marking } from "../gates.ts";
import { horsesNamed, sayName } from "../horse.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";
import { itemNamed } from "./item-bits.ts";

function fill(draft: Draft): Args {
  draft.claimAll(/\b(?:mark|check(?:ed)?)\b|\b(?:as )?(?:done|complete[d]?|finished)\b|\boff\b|\b(?:on|off|from) (?:the|my) calendar\b|(?<=day)'s\b/);
  const date = dayIn(draft, "future", { question: "What day is that item on?", anyWay: true });
  const named = horsesNamed(draft);
  if (named.length > 1) draft.ask("horse", "I can do one horse at a time. Which one first?");
  const horse = named[0];
  const { said } = itemNamed(draft, horse?.id, date);
  return { item: said, horse: horse ? sayName(draft, horse) : undefined, date };
}

export const markItemDone: Spec = {
  key: "mark_item_done",
  asks: "Mark something on the calendar as done",
  words: ["mark done", "check off", "complete"],
  gate: (low) => marking(low) && /\b(?:done|complete[d]?|finished|off)\b/.test(low) && !/\b(?:goals?|ads?|listing|sold)\b/.test(low),
  needs: ["calendar"],
  fill,
};
