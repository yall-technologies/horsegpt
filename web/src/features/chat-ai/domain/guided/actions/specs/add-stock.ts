import { STOCK_KINDS } from "../../../../../../../lib/stock-use.ts";
import type { Draft } from "../draft.ts";
import { money, planning, spending } from "../gates.ts";
import { exact, oneOf } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { STOCK_COLORS } from "./horse-words.ts";

const TAG_MOST = 40, MOST_WEIGHT = 4000, MOST_RUNS = 50;
const word = (value: string, words: string) => ({ value, pattern: new RegExp(`\\b(?:${words})\\b`) });
const KINDS = [
  ...STOCK_KINDS.filter(([k]) => k !== "other" && k !== "cattle").map(([k]) => word(k, k)),
  word("cattle", "cattle|calf|steer|heifer|cow|bull"), word("sheep", "ewe|ram"),
];
const SEXES = ["steer", "heifer", "cow", "bull", "wether", "doe", "ewe", "ram"].map((s) => word(s, s));
const USES = [
  word("team_roping", "team roping"), word("tie_down", "tie[- ]down(?: roping)?"), word("breakaway", "breakaway"), word("steer_wrestling", "steer wrestling"),
  word("goat_tying", "goat tying"), word("cutting", "cutting"), word("penning", "(?:team )?penning"), word("sorting", "(?:ranch )?sorting"),
  word("roping", "roping"), word("breeding", "breeding"),
];
const TAG = /(?:\btag(?: (?:number|no\.?|#))?:? ?#?|#)([a-z0-9][a-z0-9-]*)/;

function tagIn(draft: Draft): string {
  const hit = draft.claim(TAG)?.part(1)?.text;
  const named = /(?:[Nn]amed|[Cc]alled) (\p{Lu}[\p{L}']*)/u.exec(draft.message);
  if (named) draft.take({ from: named.index, to: named.index + named[0].length });
  const tag = draft.answers.tag?.trim().replace(/^#/, "") ?? (hit && /\d/.test(hit) ? hit : named?.[1]);
  if (!tag || tag.length > TAG_MOST || /\s/.test(tag)) return draft.ask("tag", "What is its tag number or name?");
  if (draft.records.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) draft.ask("tag", `Tag ${tag} is already on your stock list. What is the new tag?`);
  return tag;
}

function fill(draft: Draft): Args {
  const tag = tagIn(draft);
  const limit = draft.claim(/\bmax(?:imum)?(?: of)? (\d+) runs?(?: (?:a|per) day)?\b/)?.part(1)?.low;
  if (limit && (Number(limit) < 1 || Number(limit) > MOST_RUNS)) draft.ask("extra", "That runs limit looks off. Say it again.");
  const use_for = oneOf(draft, USES, "use", "What is it used for?");
  const what = "What kind of animal is it, such as cattle or goat?";
  const sex = oneOf(draft, SEXES, "sex", "Which sex is it?");
  const kind = oneOf(draft, KINDS, "kind", what) ?? (sex && KINDS.find((k) => k.pattern.test(sex))?.value) ?? draft.ask("kind", what);
  // The longer color first, so "black white face" is not also read as black.
  const color = oneOf(draft, STOCK_COLORS, "color", "Which color is it?");
  const weighed = draft.numbers().filter((n) => n.unit === "pounds" || (n.unit === null && /\bweigh(?:s|t)?(?: is)?:? $/.test(draft.low.slice(0, n.from))));
  if (weighed.length > 1) draft.ask("extra", "I see more than one weight. Say it again with one.");
  if (weighed[0]) exact(draft, weighed[0], "extra");
  const weight_lb = weighed[0]?.value;
  if (weight_lb !== undefined && (!Number.isInteger(weight_lb) || weight_lb < 1 || weight_lb > MOST_WEIGHT)) draft.ask("extra", "That weight looks off. Say it again.");
  draft.take(...weighed);
  draft.claimAll(/\b(?:add|stock|weighs|weight)\b/);
  return { tag, kind, use_for, sex, color, weight_lb, max_runs_per_day: limit ? Number(limit) : undefined };
}

export const addStock: Spec = {
  key: "add_stock",
  asks: "Add a head of cattle or other stock",
  words: ["add steer", "add cow", "add stock", "tag"],
  gate: (low) => /\badd\b/.test(low) && (/\btag\b|#[a-z]*\d|\bstock\b/.test(low) || KINDS.some((k) => k.pattern.test(low)))
    && !/\b(?:horse|mare|gelding|story|card|ride|runs? on|expense|goal|ad|listing)\b/.test(low) && !spending(low) && !money(low) && !planning(low),
  needs: ["tags"],
  notes: { key: "notes", most: 500 },
  fill,
};
