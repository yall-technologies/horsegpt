import type { Draft } from "../draft.ts";
import { copiedTitle, exact, oneOf } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { BREEDS } from "./horse-words.ts";
import { STATES } from "./states.ts";

const WORDS_MOST = 80, MOST_PRICE = 10_000_000, MOST_AGE = 40, LEAST_PRICE = 100;
const KINDS = [
  { value: "horse_sale", pattern: /\bhorses? for sale\b/ }, { value: "horse_lease", pattern: /\b(?:horses? for lease|lease horses?)\b/ },
  { value: "trailer", pattern: /\btrailers?\b/ }, { value: "tack", pattern: /\btack\b/ }, { value: "property", pattern: /\b(?:horse property|acreage)\b/ },
];
const AGE = /\b(?:under|up to|younger than|max) (\d+) (?:years?(?: old)?|yrs?|yo)\b/;

function stateIn(draft: Draft): string | undefined {
  const found = new Set<string>();
  for (const [name, code] of STATES) if (draft.claim(new RegExp(`\\b(?:in )?${name}\\b`))) found.add(code);
  for (const match of draft.message.matchAll(/\bin ([A-Z]{2})\b/g)) {
    if (!STATES.some(([, code]) => code === match[1])) continue;
    draft.take({ from: match.index, to: match.index + match[0].length });
    found.add(match[1]!);
  }
  if (found.size > 1) draft.ask("extra", "A saved search takes one state. Which one?");
  return [...found][0];
}

function fill(draft: Draft): Args {
  draft.claimAll(/\b(?:save|search|saved|alert|marketplace|me)\b/);
  const max_age = draft.claim(AGE)?.part(1)?.low;
  if (max_age && Number(max_age) > MOST_AGE) draft.ask("extra", "That age looks off. Say it again.");
  const prices: { min_price?: number; max_price?: number } = {};
  // "under 12k" is a price without a "$". A plain small number is part of the search ("3 horse").
  const priced = (x: { unit: string | null; raw: string; value: number; from: number }) =>
    x.unit === "money" || (x.unit === null && /\b(?:under|below|less than|up to|over|at least|more than|max|maximum|min|minimum)\s*$/.test(draft.low.slice(0, x.from)) && (x.value >= LEAST_PRICE || /k$/i.test(x.raw)));
  for (const n of draft.numbers().filter(priced)) {
    const lead = draft.low.slice(0, n.from);
    const key = /\b(?:under|up to|below|max(?:imum)?|less than)\s*$/.test(lead) ? "max_price" : /\b(?:over|at least|from|above|more than|min(?:imum)?)\s*$/.test(lead) ? "min_price" : null;
    if (!key || prices[key] !== undefined || n.value > MOST_PRICE) draft.ask("extra", "Is that the most or the least you want to pay? Say it like \"under $5,000\".");
    if (/\b(?:about|around)\b/.test(lead)) exact(draft, n, "extra");
    prices[key!] = n.value;
    draft.take(n);
    draft.claimAll(/\$|\b(?:under|up to|below|max|maximum|less than|over|at least|above|more than|min|minimum)\b/);
  }
  const kind = oneOf(draft, KINDS, "kind", "One kind of ad at a time. Which one?");
  const breed = oneOf(draft, BREEDS, "breed", "One breed at a time. Which one?");
  const state = stateIn(draft);
  const words = copiedTitle(draft, 0) ?? undefined;
  if (words && words.length > WORDS_MOST) draft.ask("extra", "Say the search in fewer words.");
  const args = { kind, words, breed, state, ...prices, max_age: max_age ? Number(max_age) : undefined };
  if (Object.values(args).every((v) => v === undefined)) draft.ask("extra", "What should the search look for?");
  return args;
}

export const saveMarketSearch: Spec = {
  key: "save_market_search",
  asks: "Save a marketplace search so I see new ads",
  words: ["save search", "search", "alert"],
  gate: (low) => /\bsave\b/.test(low) && /\bsearch\b/.test(low),
  fill,
};
