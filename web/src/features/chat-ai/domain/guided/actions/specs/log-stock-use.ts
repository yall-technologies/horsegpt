import type { Draft } from "../draft.ts";
import { replyNumber } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";
import { BARE_PAIR, BARE_TAGS, TAG } from "./stock-bits.ts";

const MOST_RUNS = 100, WHAT_MOST = 80;
const TIMES: Record<string, number> = { once: 1, twice: 2, thrice: 3 };
const WHAT = /\b(?:team roping|breakaway|tie[- ]down|steer wrestling|goat tying|roping|cutting|sorting|penning)(?: practice)?\b|\bpractice\b|\bjackpot\b/;

function tagIn(draft: Draft): string {
  const hit = draft.claim(TAG)?.part(1)?.text;
  const said = draft.answers.tag?.trim().replace(/^#/, "") ?? hit;
  if (!said) return draft.ask("tag", "Which head was it? Give me its tag.");
  const fits = draft.records.tags.filter((t) => t.toLowerCase() === said.toLowerCase());
  return fits.length === 1 && said.length <= WHAT_MOST / 2 ? said : draft.ask("tag", `I can't find one head with tag ${said} on your stock list. Which tag is it?`);
}

/** Every count of runs said: "3 runs", "3 times", "twice". */
function countsIn(draft: Draft, plain = false) {
  const numbers = draft.numbers().filter((n) => n.unit === "runs" || (plain && n.unit === null) || /\b(?:times|trips)$/i.test(n.raw));
  const words = draft.find(/\b(?:once|twice|thrice)\b/).map((h) => ({ from: h.from, to: h.to, value: TIMES[h.low]! }));
  const all = [...numbers, ...words].sort((a, b) => a.from - b.from);
  draft.take(...all);
  return all;
}

const whole = (draft: Draft, runs: number) => (Number.isInteger(runs) && runs >= 1 && runs <= MOST_RUNS ? runs : draft.ask("runs", "How many runs was it?"));

/** Several head, each with its own runs: "#22 3 times and #31 twice". Each count must sit plainly with its tag. */
function several(draft: Draft, tagged: RegExp): Args[] {
  const hits = draft.claimAll(tagged);
  const tags = hits.map((hit) => {
    const said = hit.part(1)!.text;
    return draft.records.tags.some((t) => t.toLowerCase() === said.toLowerCase()) ? said : draft.ask("extra", `I can't find tag ${said} on your stock list, so I haven't saved any of them.`);
  });
  const date = dayIn(draft, "past", { question: "What day were they used?" });
  const what = draft.claim(WHAT)?.text;
  const each = draft.claim(/\beach\b/);
  const counts = countsIn(draft, tagged === BARE_PAIR);
  draft.claimAll(/\b(?:runs?|ran|used|stock|cattle|steers|heifers|calves|cows|goats|each|went|worked)\b/);
  const unsure = `How many runs for each tag (${tags.join(", ")})? Say each tag with its own count, then the next.`;
  const shared = counts.length === 1 && each ? counts[0] : undefined;
  const after = counts.length === hits.length && hits.every((h, i) => counts[i]!.from >= h.to && counts[i]!.from < (hits[i + 1]?.from ?? Infinity));
  const before = counts.length === hits.length && hits.every((h, i) => counts[i]!.to <= h.from && counts[i]!.from >= (hits[i - 1]?.to ?? 0));
  if (!shared && !after && !before) draft.ask("extra", unsure);
  if (new Set(tags.map((t) => t.toLowerCase())).size !== tags.length) draft.ask("extra", unsure);
  return tags.map((tag, i) => ({ tag, runs: whole(draft, (shared ?? counts[i]!).value), date, what }));
}

function fill(draft: Draft): Args | Args[] {
  if (draft.find(new RegExp(TAG.source, "g")).length > 1) return several(draft, TAG);
  if (!draft.answers.tag && !draft.find(TAG).length && BARE_TAGS.test(draft.low)) return several(draft, BARE_PAIR);
  if (!draft.answers.tag && !draft.find(TAG).length) draft.ask("tag", "Which tags ran, and how many runs each?");
  const tag = tagIn(draft);
  const date = dayIn(draft, "past", { question: "What day was it used?" });
  const found = countsIn(draft);
  const given = replyNumber(draft, "runs");
  if (given === undefined && found.length !== 1) draft.ask("runs", "How many runs was it?");
  const runs = whole(draft, given ?? found[0]!.value);
  const what = draft.claim(WHAT)?.text;
  draft.claimAll(/\b(?:runs?|ran|used|stock|cattle|steers|heifers|calves|cows|goats|each|went)\b/);
  return { tag, runs, date, what };
}

export const logStockUse: Spec = {
  key: "log_stock_use",
  asks: "Save how many runs one head of stock was used",
  words: ["runs", "steer", "tag", "used"],
  gate: (low) => (/\bruns?\b|\bran\b|\bused\b/.test(low) || BARE_TAGS.test(low)) && (TAG.test(low) || /\b(?:stock|steers|heifers|calves|cattle)\b/.test(low)) && !/\bgoals?\b|\badd (?:a|an)\b|\bmax\b|\bremind/.test(low),
  needs: ["tags"],
  notes: { key: "notes", most: 500 },
  fill,
};
