// The price of an ad and how it works. Only a clear amount counts; anything else is a question.
import { priceModesFor, type Kind } from "../../../../../../../lib/market/core.ts";
import type { Draft } from "../draft.ts";
import { exact } from "../read-bits.ts";

const MOST = 10_000_000, LEAST_BARE = 20, FIRST_YEAR = 1900, LAST_YEAR = 2099;
const WHAT = "What price should the ad show, in dollars? You can also say call for price.";
const LEAD = /(?:\bfor|\basking(?: price)?(?: is)?|\bpriced at|\bprice(?: is|:)?|\badoption fee(?: is| of|:)?)\s*$/;
const BEFORE_MODE = /^\s*,?\s*(?:obo\b|or best offer\b|firm\b)/;
// What may follow a bare number for it to be a price and not a count of something.
const ENDS = /^\s*(?:$|[.,;!?]|obo\b|or best offer\b|firm\b|in\b|each\b|a month\b|per month\b|\/ ?mo\b)/;
const MODES = [
  { value: "obo", pattern: /\b(?:obo|or best offer)\b/ },
  { value: "call", pattern: /\bcall (?:me )?for (?:the )?(?:price|pricing)\b/ },
  { value: "free", pattern: /\bfor free\b|\bfree to (?:a )?good home\b|\b(?:is|its|it's) free\b(?! (?:of|from))|(?:^|[,.;]\s*)free(?=\s*(?:$|[.,;!]|in\b))/ },
  { value: "adoption_fee", pattern: /\badoption fee\b/ },
  { value: "auction", pattern: /\bauction\b/ },
] as const;
// An amount that may not be the asking price: a range, a cost, shipping, a deposit, a price apiece.
const OTHER_BEFORE = /\b(?:paid|cost(?: me)?|was|retails?(?: for)?|worth|new for|shipping(?: is)?|deposit(?: of| is)?|trade)\s*$/;
const OTHER_AFTER = /^\s*(?:(?:-|to |or )\s*\$?\d|\+|(?:shipping|deposit|down|off|new|value|extra|more|less|each|apiece|for (?:both|all|the pair)|per (?:ride|hour|head)|an? (?:ride|hour|piece))\b)/;
const REPLY = /^\s*\$? ?(\d[\d,]*(?:\.\d\d?)?)(k)?\s*(?:dollars|bucks)?\s*(obo|or best offer|firm)?\s*[.!]*$/;
const THOUSAND = 1000;

export type Money = { price?: number; price_mode?: string };

export function moneyIn(draft: Draft, kind: Kind): Money {
  const modes = new Set<string>();
  const prices: number[] = [];
  const reply = draft.reply("price");
  for (const n of draft.numbers()) {
    const before = draft.low.slice(0, n.from), after = draft.low.slice(n.to), lead = LEAD.exec(before);
    const bare = n.unit === null && ((lead !== null && ENDS.test(after)) || BEFORE_MODE.test(after));
    if (n.unit !== "money" && !bare) continue;
    const year = n.unit === null && n.value >= FIRST_YEAR && n.value <= LAST_YEAR && /^\d{4}$/.test(n.raw);
    if (!reply && (year || (bare && n.value < LEAST_BARE))) draft.ask("price", WHAT);
    if (!reply && (OTHER_BEFORE.test(before) || OTHER_AFTER.test(after))) draft.ask("price", WHAT);
    if (!reply) exact(draft, n, "price");
    prices.push(n.value);
    draft.take(n);
    if (lead) draft.take({ from: lead.index, to: n.from });
    draft.claimAll(/\$/);
  }
  for (const mode of MODES) if (draft.claimAll(mode.pattern).length) modes.add(mode.value);
  if (reply) {
    prices.length = 0;
    const said = MODES.filter((m) => m.pattern.test(reply.low)).map((m) => m.value);
    const typed = REPLY.exec(reply.low);
    if (typed) {
      prices.push(Number(typed[1]!.replaceAll(",", "")) * (typed[2] ? THOUSAND : 1));
      if (typed[3] && typed[3] !== "firm") modes.add("obo");
    } else if (said.length === 1 && !/\d/.test(reply.low)) {
      modes.clear();
      modes.add(said[0]!);
    } else draft.ask("price", WHAT);
  }
  if (new Set(prices).size > 1) draft.ask("price", "I see more than one amount. What one price should the ad show?");
  if (modes.size > 1) draft.ask("price", WHAT);
  const price = prices[0], mode = [...modes][0];
  if (price !== undefined && (price <= 0 || price > MOST)) draft.ask("price", WHAT);
  const allowed: readonly string[] = priceModesFor(kind);
  const none = kind === "rehome" ? "Is it free to a good home, or is there an adoption fee? Say free, or the fee in dollars." : WHAT;
  // An adoption ad's plain amount is its fee.
  const used = mode ?? (price !== undefined && kind === "rehome" ? "adoption_fee" : undefined);
  if (used && !allowed.includes(used)) draft.ask("price", `That kind of ad can't be priced that way. ${none}`);
  if ((used === "free" || used === "call") && price !== undefined) draft.ask("price", "Should the ad show that amount, or no price? Say the amount, or say free or call for price.");
  if (price === undefined && used !== "free" && used !== "call") draft.ask("price", none);
  return { price, price_mode: used };
}
