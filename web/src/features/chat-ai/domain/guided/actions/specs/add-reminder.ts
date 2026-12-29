import type { Draft } from "../draft.ts";
import { sayName } from "../horse.ts";
import { copiedTitle, textField } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn, timeIn } from "../when.ts";
import { claimHorses, cutForHorse, namedAside, repeatIn } from "./plan-bits.ts";

const TITLE_MOST = 200;
const TRIGGER = /\b(?:remind me|(?:(?:i|we) )?(?:still |really |just )?(?:need|want|could use)(?: a| another)?(?: quick)? reminder|(?:set|add|make|create)(?: up)?(?: me)?(?: a| another)? reminder|new reminder|reminder)\b:?/;

function fill(draft: Draft): Args {
  const named = namedAside(draft);
  draft.claimAll(/\b(?:on|to|in) (?:the|my) calendar\b/);
  const trigger = draft.claim(TRIGGER) ?? { to: 0 };
  const repeat = repeatIn(draft);
  draft.claimAll(/\b(?:starting|beginning)\b/);
  const date = dayIn(draft, "future", { required: true, question: "What day should I remind you?" });
  const time = timeIn(draft);
  if (named.length > 1) draft.ask("horse", "A reminder is for one horse. Which one, or should I leave the horse off?");
  cutForHorse(draft);
  const found = draft.answers.title ? null : copiedTitle(draft, trigger.to);
  if (draft.answers.title) draft.take({ from: trigger.to, to: draft.message.length });
  const title = textField(draft, "title", found, "What should the reminder say?", TITLE_MOST);
  claimHorses(draft);
  return { title, date, time, horse: named[0] ? sayName(draft, named[0]) : undefined, repeat };
}

export const addReminder: Spec = {
  key: "add_reminder",
  asks: "Set a reminder for something coming up",
  words: ["remind me", "reminder"],
  // "Remind me to move the horses" is a reminder. "Move the reminder" is not.
  gate: (low) => /\bremind(?:er)?\b/.test(low) && !/^(?:(?:can|could|will|would) you )?(?:please )?(?:move|reschedule|push|mark|check off)\b/.test(low),
  horseOptional: true,
  fill,
};
