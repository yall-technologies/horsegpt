import type { Draft } from "../draft.ts";
import { horseName } from "../horse.ts";
import { replyNumber } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";
import { planItems, START, type PlanRow } from "./plan-items.ts";

const DEFAULT_WEEKS = 4, MOST_WEEKS = 26, TITLE_MOST = 120, GOAL_MOST = 300;
const PLAN = "(?:(?:training|work ?out|exercise|conditioning|riding) (?:plan|schedule|program|routine)|\\d+[ -](?:weeks?|wks?) plan|(?:one|two|three|four|five|six|eight|ten|twelve)[ -](?:weeks?|wks?) plan)";
const OPENS = new RegExp(`^(?:${PLAN}\\b|(?:(?:can|could|will|would) you )?(?:please )?(?:make|build|write|create|set up|start|save|add|new|put together)\\b.*\\b${PLAN}\\b)`);
const NOT_THIS = /^(?:how|what|when|where|why|who|which|do|does|did|is|are|was|should|am|has|have)\b|\bwrite (?:it |this |that )?down\b|\b(?:remind|calendar|delete|cancel|move|change|update|edit|mark|show me|find)\b/;
const TITLE = /\b(?:called|titled|named)\s+(?:"([^"\n]+)"|([^,.;:\n"]+))/;
const GOAL = /\bgoal(?: is| of)?\s*:?\s*(?:is )?(?:to )?([^,.;:\n]+)/;
const EACH_WEEK = /\b(?:each|every|per) week\b|\bweekly\b|(?<!\bfor )\ba week\b(?! (?:plan|program|schedule))/;
const LENGTH = /\b(?:weeks?|wks?|months?|season|until|till|through|couple|few|winter|spring|summer|fall)\b/;
const STARTING = /\b(?:start(?:s|ing)?|begin(?:s|ning)?)(?: on| from)? (?:(?:next|this) )?$/;
const HOW_LONG = "How many weeks should the plan run? Pick from 1 to 26.";

function weeksIn(draft: Draft): number {
  draft.claimAll(EACH_WEEK);
  const given = replyNumber(draft, "weeks");
  const said = draft.numbers().filter((n) => n.unit === "weeks");
  draft.take(...said);
  if (said.length) draft.claimAll(/\bnext(?= \S+[ -]?(?:weeks?|wks?)\b)/);
  // "starting next week" is about the start day, which is read later.
  const vague = draft.find(new RegExp(`(?:\\b(?:the )?next |\\b(?:a|all) )?${LENGTH.source}`)).filter((v) => !STARTING.test(draft.low.slice(0, v.from)));
  draft.take(...vague);
  const weeks = given ?? (said.length === 1 && !vague.length ? said[0]!.value : !said.length && !vague.length ? DEFAULT_WEEKS : undefined);
  if (weeks === undefined || !Number.isInteger(weeks) || weeks < 1 || weeks > MOST_WEEKS) return draft.ask("weeks", HOW_LONG);
  return weeks;
}

function fill(draft: Draft): Args {
  const titled = draft.claim(TITLE);
  const goalHit = draft.claim(GOAL);
  const goal = goalHit?.part(1)?.text.trim();
  if (goal && goal.length > GOAL_MOST) draft.ask("extra", "That goal is too long. Say the plan again with a shorter goal.");
  draft.claimAll(START);
  // The horse first, so "for Junie" after an exercise is not read as part of it.
  const horse = horseName(draft, false);
  const rows: PlanRow[] = planItems(draft);
  const weeks = weeksIn(draft);
  const day = dayIn(draft, "future", { field: "starts_on", question: "What day should the plan start?" });
  draft.claimAll(/\b(?:make|build|write|create|set up|put together|start)\b/);
  draft.claimAll(/\b(?:training|work ?out|exercise|conditioning|riding)?\s?(?:plan|schedule|program|routine)\b/);
  const named = (titled?.part(1) ?? titled?.part(2))?.text.trim();
  const title = named || (horse ? `${horse} training plan` : "Training plan");
  if (title.length > TITLE_MOST) draft.ask("extra", "That plan name is too long. Say the plan again with a shorter name.");
  return { title, horse, goal, starts_on: day ?? draft.today, weeks, items: rows };
}

export const addTrainingPlan: Spec = {
  key: "add_training_plan",
  asks: "Build a training plan",
  words: ["training plan", "workout schedule", "week plan", "exercise plan"],
  gate: (low) => OPENS.test(low) && !NOT_THIS.test(low),
  leads: true,
  horseOptional: true,
  fill,
};
