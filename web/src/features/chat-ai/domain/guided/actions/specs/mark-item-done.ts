import type { Draft } from "../draft.ts";
import { marking } from "../gates.ts";
import { horsesNamed, sayName } from "../horse.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";
import { itemNamed } from "./item-bits.ts";

function fill(draft: Draft): Args {
  draft.claimAll(/\b(?:mark|(?:check|tick|cross|scratch)(?:ed)?|strike)\b|\b(?:off|from) (?:the|my|our) (?:list|to[- ]?dos?(?: list)?)\b|\b(?:as )?(?:done|complete[d]?|finished)\b|\boff\b|\bput\b|\b(?:on|off|from) (?:the|my) calendar\b|(?<=day)'s\b/);
  // "Got it done today" says when it was done, not which item, unless something is on the calendar that day.
  if (!draft.records.calendar.some((r) => r.on === draft.today)) draft.claimAll(/\b(?:today|this morning|tonight|just now)\b/);
  draft.claimAll(/\b(?:got|get|finally|already|at last)\b/);
  const date = dayIn(draft, "future", { question: "What day is that item on?", anyWay: true });
  const named = horsesNamed(draft);
  if (named.length > 1) draft.ask("horse", "I can do one horse at a time. Which one first?");
  const horse = named[0];
  const { said, item, needsDay } = itemNamed(draft, horse?.id, date);
  return { item: said, horse: horse ? sayName(draft, horse) : undefined, date: date ?? (needsDay ? item.on : undefined) };
}

export const markItemDone: Spec = {
  key: "mark_item_done",
  asks: "Mark something on the calendar as done",
  words: ["mark done", "check off", "complete"],
  gate: (low) => marking(low) && /\b(?:done|complete[d]?|finished|off)\b/.test(low) && !/\b(?:goals?|ads?|listing|sold)\b/.test(low),
  needs: ["calendar"],
  fill,
};
