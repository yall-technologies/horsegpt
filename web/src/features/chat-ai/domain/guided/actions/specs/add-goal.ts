import { datesIn, numbersIn, periodsIn } from "../../../../../../core/ai/guided/index.ts";
import type { Draft } from "../draft.ts";
import { sayName } from "../horse.ts";
import { copiedTitle, textField } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";
import { claimHorses, cutForHorse, namedAside } from "./plan-bits.ts";

const TITLE_MOST = 120, MOST_TARGET = 100_000;
const TRIGGER = /\bgoal\b(?: for (?:my )?[a-z']+(?=\s*(?::|to\b)))?(?: (?:of|to|is)\b)?\s*:?/;
const RIDES = /\b(?:ride|rides|rode|riding|ridin)\b/;
const PER_WEEK = /(?:\b(?:rides?|times|days)|\d ?x) (?:a|per|each|every) week\b/;
const MINUTES = /\bminutes (?:a|per|each|every) week\b/;
const RUN = /\b(?:run|barrel|pattern|time|under)\b/;

/** Kind and target from the title's own words. Anything else is "Something else" with no target. */
function measure(title: string): { kind: string; target?: number } {
  const low = title.toLowerCase(), numbers = numbersIn(title);
  const only = numbers.length === 1 ? numbers[0]!.value : undefined;
  if (only !== undefined && only <= MOST_TARGET) {
    if (PER_WEEK.test(low) && RIDES.test(low)) return { kind: "rides_per_week", target: only };
    if (MINUTES.test(low)) return { kind: "minutes_per_week", target: only };
    if (/\bsec(?:ond)?s?\b/.test(low) && RUN.test(low)) return { kind: "run_time", target: only };
  }
  return { kind: "custom" };
}

/** A day said with "by" is when the goal ends. */
function endOf(draft: Draft): string | undefined {
  const spans = [...datesIn(draft.message, draft.today, "future"), ...periodsIn(draft.message, draft.today)];
  const by = draft.find(/\bby (?:the )?(?:end of )?/).find((b) => spans.some((s) => s.from >= b.from && s.from <= b.to) || /end of/.test(b.low));
  if (!by) return undefined;
  const day = dayIn(draft, "future", { field: "ends", required: true, question: "What day should the goal end?" });
  draft.take(by);
  return day;
}

function fill(draft: Draft): Args {
  const named = namedAside(draft);
  const trigger = draft.claim(TRIGGER) ?? { to: 0 };
  const ends_on = endOf(draft);
  if (named.length > 1) draft.ask("horse", "A goal is for one horse. Which one?");
  cutForHorse(draft);
  const found = draft.answers.title ? null : copiedTitle(draft, trigger.to);
  if (draft.answers.title) draft.take({ from: trigger.to, to: draft.message.length });
  const title = textField(draft, "title", found, "What is the goal?", TITLE_MOST);
  claimHorses(draft);
  draft.claimAll(/\b(?:add|set|make|new|create|save|put)\b/);
  return { ...measure(title), title, horse: named[0] ? sayName(draft, named[0]) : undefined, ends_on };
}

export const addGoal: Spec = {
  key: "add_goal",
  asks: "Set a new goal",
  words: ["new goal", "set a goal", "goal"],
  gate: (low) => /\bgoal\b/.test(low) && /\b(?:add|set|make|new|create|save|put)\b/.test(low) && !/\b(?:mark|met|reached|hit|achieved|accomplished)\b/.test(low),
  horseOptional: true,
  fill,
};
