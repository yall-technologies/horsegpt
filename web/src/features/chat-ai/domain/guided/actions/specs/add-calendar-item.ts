import type { Draft } from "../draft.ts";
import { marking, moving, planning } from "../gates.ts";
import { sayName } from "../horse.ts";
import { copiedTitle, textField } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn, timeIn } from "../when.ts";
import { claimHorses, cutForHorse, namedAside, repeatIn } from "./plan-bits.ts";

const TITLE_MOST = 200, MOST_HORSES = 30;
const TRIGGER = /\b(?:schedule|book|add|put|set up|set|save)\b(?: (?:a|an|the))?|\bcalendar:|\b(?:need|want|could use) (?:a |an |another )?(?:calendar )?(?:entry|item|note|spot)\b(?: for\b)?/;

function fill(draft: Draft): Args {
  const named = namedAside(draft);
  draft.claimAll(/\b(?:on|to|in) (?:the|my) calendar\b/);
  const trigger = draft.claim(TRIGGER) ?? { to: 0 };
  const repeat = repeatIn(draft);
  draft.claimAll(/\b(?:starting|beginning)\b/);
  const date = dayIn(draft, "future", { required: true, question: "What day is it?" });
  const time = timeIn(draft);
  if (named.length > 1) draft.claimAll(/,? ?\beach(?: one| of them)?\b|,? ?\b(?:both|all) of them\b/);
  if (draft.find(/\b(?:all|every|both|everyone)\b/).length) draft.ask("extra", "Name the horses it is for, or leave them out for a barn item.");
  if (named.length > MOST_HORSES) draft.ask("extra", "That is too many horses for one go.");
  cutForHorse(draft);
  const found = draft.answers.title ? null : copiedTitle(draft, trigger.to);
  if (draft.answers.title) draft.take({ from: trigger.to, to: draft.message.length });
  const title = textField(draft, "title", found, "What should the calendar item be called?", TITLE_MOST);
  claimHorses(draft);
  return { title, date, time, horses: named.length ? named.map((h) => sayName(draft, h)) : undefined, repeat };
}

export const addCalendarItem: Spec = {
  key: "add_calendar_item",
  asks: "Put a visit, lesson, show or haul on the calendar",
  words: ["calendar", "schedule", "book", "appointment"],
  gate: (low) => planning(low) && !/\bremind|\bgoals?\b/.test(low) && !moving(low) && !marking(low),
  horseOptional: true,
  fill,
};
