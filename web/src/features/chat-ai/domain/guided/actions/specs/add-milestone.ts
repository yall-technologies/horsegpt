import type { Draft } from "../draft.ts";
import { horseName } from "../horse.ts";
import { copiedTitle, textField } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";

const TITLE_MOST = 120;
const TAIL = /\b(?:to|in|on) (?:[a-z']+'s|her|his|the) (?:story|milestones)\b/;
const HEAD = /\b(?:add|save|log|put)\b(?: a)?(?: new)?(?: milestone)?(?: for [a-z']+)?:?/;

function fill(draft: Draft): Args {
  const tail = draft.find(TAIL)[0];
  const horse = horseName(draft, true);
  if (tail) draft.take(tail);
  const date = dayIn(draft, "past", { question: "What day did it happen?" });
  const head = draft.claim(HEAD);
  draft.claimAll(/\bmilestones?\b|\bstory\b/);
  const found = draft.answers.title || !head ? null : copiedTitle(draft, head.to);
  if (draft.answers.title && head) draft.take({ from: head.to, to: draft.message.length });
  const title = textField(draft, "title", found, "What happened? Give me a short title.", TITLE_MOST);
  return { horse, title, date };
}

export const addMilestone: Spec = {
  key: "add_milestone",
  asks: "Add something that happened to a horse's story",
  words: ["milestone", "story"],
  gate: (low) => /\b(?:milestone|story)\b/.test(low) && /\b(?:add|put|save|log)\b/.test(low) && !/\bwrite\b/.test(low),
  fill,
};
