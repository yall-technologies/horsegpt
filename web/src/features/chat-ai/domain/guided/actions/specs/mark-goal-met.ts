import { horsesIn } from "../../pieces/index.ts";
import type { Draft } from "../draft.ts";
import { CROSSING, marking } from "../gates.ts";
import { label } from "../horse.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { freeWords } from "./item-bits.ts";

const SHOWN = 4, TELLING = 4;
const DONE = /\b(?:met|reached|done|hit|achieved|accomplished|completed?|off)\b/;
// The clause that asks for the goal to be marked.
const ORDER = new RegExp(`(?:\\bmark\\b|${CROSSING.source})[^.;!,]*`);

/** "Tuck loaded fine, mark that goal done": the one open goal about what was just told. */
function toldOf(draft: Draft, told: string): string[] {
  // A figure or a "no" may mean the goal was not met after all.
  if (/\d|\b(?:not|almost|nearly|close)\b|n't\b/.test(told)) return [];
  const names = horsesIn(told, draft.horses).found.map((f) => label(f.horse).toLowerCase());
  const words = [...names, ...told.split(/[^a-z]+/).filter((w) => w.length >= TELLING && !["today", "yesterday", "right", "goal"].includes(w))];
  // A goal with a figure in it needs the figure, not just the horse.
  return draft.records.goals.filter((title) => !/\d/.test(title) && words.some((w) => new RegExp(`\\b${w}\\b`).test(title.toLowerCase())));
}

function fill(draft: Draft): Args {
  const order = draft.find(ORDER)[0];
  const told = order && /\b(?:that|the|this) goal\b/.test(order.low) ? `${draft.low.slice(0, order.from)} ${draft.low.slice(order.to)}` : "";
  if (told) draft.take({ from: 0, to: order!.from }, { from: order!.to, to: draft.message.length });
  draft.claimAll(/\b(?:mark|check|tick|cross|scratch|strike)\b(?= )|\b(?:off|from) (?:the|my|our) (?:list|to[- ]?dos?(?: list)?)\b|\bgoals?\b|\bas\b|\b(?:that|the|this)\b/);
  draft.claimAll(DONE);
  draft.claimAll(/\b(?:please|sir|ma'?am|y'?all|buddy|darlin'?)\b/);
  const words = freeWords(draft, "goal");
  const said = words.join(" ");
  let hits = words.length ? draft.records.goals.filter((title) => words.every((w) => title.toLowerCase().includes(w))) : [];
  if (!words.length && told) hits = toldOf(draft, told);
  if (hits.length !== 1) {
    const list = (hits.length ? hits : draft.records.goals).slice(0, SHOWN).map((t) => `"${t}"`).join(", ");
    draft.ask("goal", list ? `Which goal did you meet: ${list}?` : "You have no open goals that I can see. Which goal do you mean?");
  }
  return { goal: said || hits[0]!.toLowerCase() };
}

export const markGoalMet: Spec = {
  key: "mark_goal_met",
  asks: "Mark one of my goals as met",
  words: ["goal met", "reached goal", "mark goal"],
  gate: (low) => /\bgoals?\b/.test(low) && DONE.test(low.replace(/\boff\b/g, marking(low) ? "off" : "")),
  needs: ["goals"],
  fill,
};
