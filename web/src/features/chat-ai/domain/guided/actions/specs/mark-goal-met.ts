import type { Draft } from "../draft.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { freeWords } from "./item-bits.ts";

const SHOWN = 4;
const DONE = /\b(?:met|reached|done|hit|achieved|accomplished|completed?)\b/;

function fill(draft: Draft): Args {
  draft.claimAll(/\b(?:mark|check off)\b|\bgoals?\b|\bas\b/);
  draft.claimAll(DONE);
  const words = freeWords(draft, "goal");
  const said = words.join(" ");
  const hits = words.length ? draft.records.goals.filter((title) => words.every((w) => title.toLowerCase().includes(w))) : [];
  if (hits.length !== 1) {
    const list = (hits.length ? hits : draft.records.goals).slice(0, SHOWN).map((t) => `"${t}"`).join(", ");
    draft.ask("goal", list ? `Which goal did you meet: ${list}?` : "You have no open goals that I can see. Which goal do you mean?");
  }
  return { goal: said };
}

export const markGoalMet: Spec = {
  key: "mark_goal_met",
  asks: "Mark one of my goals as met",
  words: ["goal met", "reached goal", "mark goal"],
  gate: (low) => /\bgoals?\b/.test(low) && DONE.test(low),
  needs: ["goals"],
  fill,
};
