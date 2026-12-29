import { datesIn, type DateFound } from "../../../../../../core/ai/guided/index.ts";
import type { Draft } from "../draft.ts";
import { moving } from "../gates.ts";
import { horsesNamed, sayName } from "../horse.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";
import { itemNamed } from "./item-bits.ts";

/** The day the item is on now: said with "from", or as "Friday's farrier". */
function fromDay(draft: Draft): DateFound | undefined {
  const all = datesIn(draft.message, draft.today, "future");
  return all.find((d) => /\bfrom (?:the )?$/.test(draft.low.slice(0, d.from)) || draft.low.startsWith("'s", d.to));
}

function fill(draft: Draft): Args {
  draft.claimAll(/\b(?:got |was |been |is |were )?(?:moved|pushed|bumped|rescheduled|move|reschedule|push|bump)(?: back| out| up)?\b|\b(?:on|off|from) (?:the|my) calendar\b|(?<=day)'s\b/);
  const from = fromDay(draft);
  if (from && !from.sure) draft.ask("extra", `Which day do you mean by "${draft.slice(from)}"? Say the move again with the date.`);
  if (from) draft.take(from);
  draft.claimAll(/\bfrom\b/);
  const to = dayIn(draft, "future", { field: "to", required: true, question: "What day should I move it to?" })!;
  const named = horsesNamed(draft);
  if (named.length > 1) draft.ask("horse", "I can do one horse at a time. Which one first?");
  const horse = named[0];
  const { said, item, needsDay } = itemNamed(draft, horse?.id, from?.day);
  return { item: said, horse: horse ? sayName(draft, horse) : undefined, from_date: from?.day ?? (needsDay ? item.on : undefined), to_date: to };
}

export const moveCalendarItem: Spec = {
  key: "move_calendar_item",
  asks: "Move something on the calendar to another day",
  words: ["move", "reschedule", "push", "bump", "pushed back"],
  gate: (low) => moving(low) && !/\b(?:goals?|ads?|listing|story|remind me to)\b/.test(low),
  needs: ["calendar"],
  fill,
};
