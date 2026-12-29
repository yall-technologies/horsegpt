import type { Draft } from "../draft.ts";
import { replyNumber } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";

const MOST_RUNS = 100, WHAT_MOST = 80;
const TAG = /(?:\btag ?#?|#|\b(?:steer|heifer|calf|cow|goat|bull) #?)([a-z0-9-]*\d[a-z0-9-]*)/;
const WHAT = /\b(?:team roping|breakaway|tie[- ]down|steer wrestling|goat tying|roping|cutting|sorting|penning)(?: practice)?\b|\bpractice\b|\bjackpot\b/;

function tagIn(draft: Draft): string {
  const hit = draft.claim(TAG)?.part(1)?.text;
  const said = draft.answers.tag?.trim().replace(/^#/, "") ?? hit;
  if (!said) return draft.ask("tag", "Which head was it? Give me its tag.");
  const fits = draft.records.tags.filter((t) => t.toLowerCase() === said.toLowerCase());
  return fits.length === 1 && said.length <= WHAT_MOST / 2 ? said : draft.ask("tag", `I can't find one head with tag ${said} on your stock list. Which tag is it?`);
}

function fill(draft: Draft): Args {
  const tag = tagIn(draft);
  const date = dayIn(draft, "past", { question: "What day was it used?" });
  const found = draft.numbers().filter((n) => n.unit === "runs");
  draft.take(...found);
  const given = replyNumber(draft, "runs");
  if (given === undefined && found.length !== 1) draft.ask("runs", "How many runs was it?");
  const runs = given ?? found[0]!.value;
  if (!Number.isInteger(runs) || runs < 1 || runs > MOST_RUNS) draft.ask("runs", "How many runs was it?");
  const what = draft.claim(WHAT)?.text;
  draft.claimAll(/\b(?:runs?|ran|used|stock)\b/);
  return { tag, runs, date, what };
}

export const logStockUse: Spec = {
  key: "log_stock_use",
  asks: "Save how many runs one head of stock was used",
  words: ["runs", "steer", "tag", "used"],
  gate: (low) => /\bruns?\b|\bran\b|\bused\b/.test(low) && (TAG.test(low) || /\bstock\b/.test(low)) && !/\bgoals?\b|\badd (?:a|an)\b|\bmax\b|\bremind/.test(low),
  needs: ["tags"],
  notes: { key: "notes", most: 500 },
  fill,
};
