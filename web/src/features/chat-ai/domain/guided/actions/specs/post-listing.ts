// A new marketplace ad. It goes public, so every word in it is the member's own or from their horse's record.
import { HORSE_KINDS } from "../../../../../../../lib/market/core.ts";
import type { Span } from "../../../../../../core/ai/guided/index.ts";
import type { Draft } from "../draft.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { STATES } from "./states.ts";
import { listedHorse } from "./listing-horse.ts";
import { kindOf, THINGS } from "./listing-kind.ts";
import { moneyIn } from "./listing-money.ts";

const TITLE_LEAST = 3, TITLE_MOST = 120, TEXT_MOST = 5000;
const STATE_ASK = "Which state is it in?";
const NOT_CITY = /\b(?:in|good|great|excellent|nice|condition|shape|the|my|a|an|barn|used|new|like|perfect|and|very|fair|north|south|east|west|central|rural|area|near|outside|all)\b/;
// Two-letter codes that are also everyday words need capitals.
const WORDLIKE = new Set(["in", "or", "me", "ok", "hi", "oh", "la", "al", "ma", "pa", "id"]);
const CODES = new Set(STATES.map(([, code]) => code));
const EDGE = /^(?:my|a|an|the|our|this|some|for|in|to|and|of|at|on|is|it|up|with|also|please|pls|asking|price|[,:;.!-])$/i;
// A description keeps the member's sentence; only loose joining words come off.
const LOOSE = /^(?:and|in|for|at|on|up|with|also|please|pls|asking|price|[,:;.!-])$/i;
const COMMAND = [
  /^(?:(?:hey|hi|ok|okay|so|please|pls|can you|could you|will you|i want to|i need to|i'd like to|help me)\b[\s,]*)*(?:post|list|put|make|create|add|sell|advertise)\b(?: up\b)?(?: me\b)?/,
  /\b(?:(?:a|an|the|my) )?(?:new )?(?:(?:marketplace|sale|for sale) )?(?:ad|listing)\b(?: (?:for|to sell|on|about)\b)?/,
  /\b(?:on|to|in) (?:the )?(?:marketplace|market)\b/,
  /\b(?:(?:up )?for (?:sale|lease|adoption)|to sell|selling)\b/,
];

/** A state, with the city only when "in <city>" runs right into it. */
function placeIn(draft: Draft): { state: string; city?: string } {
  const reply = draft.reply("state");
  const found: (Span & { code: string })[] = [];
  const free = (from: number, to: number) => !draft.used.some((u) => u.from < to && from < u.to) && !found.some((f) => f.from < to && from < f.to);
  const placed = (from: number, to: number) => /(?:\bin(?: [a-z]+){0,3}|,)\s*$/.test(draft.low.slice(0, from)) || /^\s*(?:$|[.;!])/.test(draft.low.slice(to));
  for (const [name, code] of STATES) {
    for (const m of draft.low.matchAll(new RegExp(`\\b${name}\\b`, "g"))) {
      const to = m.index + m[0].length;
      if (free(m.index, to) && placed(m.index, to)) found.push({ from: m.index, to, code });
    }
  }
  for (const m of draft.message.matchAll(/(?<![\p{L}'])[A-Za-z]{2}(?![\p{L}'])/gu)) {
    const code = m[0].toUpperCase(), to = m.index + 2, before = draft.low.slice(0, m.index);
    if (!CODES.has(code) || !free(m.index, to)) continue;
    const capital = m[0] === code && (/(?:\bin|,)\s*$/.test(before) || /\bin [a-z .]+ $/.test(before));
    const small = !WORDLIKE.has(m[0].toLowerCase()) && /\bin (?:[a-z]+,? )*$/.test(before) && /^\s*(?:$|[.,;!])/.test(draft.low.slice(to));
    if (capital || small) found.push({ from: m.index, to, code });
  }
  if (reply) {
    const said = reply.low.replace(/^\s*(?:it's|its|in)\s+|[.!\s]+$/g, "").trim();
    const code = STATES.find(([name, c]) => name === said || c.toLowerCase() === said)?.[1];
    if (!code) draft.ask("state", STATE_ASK);
    draft.take(...found);
    return { state: code! };
  }
  if (new Set(found.map((f) => f.code)).size !== 1) draft.ask("state", STATE_ASK);
  const at = found[0]!;
  const lead = /\bin ([a-z.]+(?: [a-z.]+){0,2}),? $/.exec(draft.low.slice(0, at.from));
  draft.take(...found);
  if (!lead || NOT_CITY.test(lead[1]!) || !free(lead.index, at.from - 1)) {
    draft.claimAll(/\bin(?=\s+(?:$|[.,;!]))/);
    const bareIn = /\bin\s*$/.exec(draft.low.slice(0, at.from));
    if (bareIn) draft.take({ from: bareIn.index, to: at.from });
    return { state: at.code };
  }
  const from = lead.index + "in ".length;
  draft.take({ from: lead.index, to: at.from });
  return { state: at.code, city: draft.message.slice(from, from + lead[1]!.length) };
}

/** The member's words that no field used, as separate stretches with filler trimmed off their ends. */
function stretches(draft: Draft): string[] {
  const cuts = [...draft.used].sort((a, b) => a.from - b.from);
  const pieces: string[] = [];
  let at = 0;
  for (const cut of [...cuts, { from: draft.message.length, to: draft.message.length }]) {
    if (cut.from > at) pieces.push(...draft.message.slice(at, cut.from).split(/(?:[;!?\n]|[.,](?!\d))+/));
    at = Math.max(at, cut.to);
  }
  draft.take({ from: 0, to: draft.message.length });
  return pieces.flatMap((piece) => {
    const words = piece.split(/\s+/).filter(Boolean);
    if (words.every((w) => EDGE.test(w))) return [];
    while (words.length && LOOSE.test(words[0]!)) words.shift();
    while (words.length && LOOSE.test(words[words.length - 1]!)) words.pop();
    const text = words.join(" ").replace(/^[\s,:.$-]+|[\s,:.$-]+$/g, "");
    return /[\p{L}\p{N}]/u.test(text) ? [text] : [];
  });
}

function fill(draft: Draft): Args {
  const kind = kindOf(draft);
  let horse: string | undefined, fromRecord: string | undefined;
  if (HORSE_KINDS.includes(kind)) {
    ({ horse, title: fromRecord } = listedHorse(draft));
  }
  const asked = draft.claim(/\b(?:titled|title(?: it)?:?|headline:?|call the ad) +["“]?([^"”.;!\n]+)["”]?/)?.part(1)?.text.trim();
  const money = moneyIn(draft, kind);
  if (money.price !== undefined && (/\b(?:a|per) (?:week|day|year)\b/.test(draft.low) || (kind !== "horse_lease" && kind !== "horse_share" && /\b(?:a|per) month\b|\/ ?mo\b/.test(draft.low)))) draft.ask("price", "Ad prices are one amount, or per month for a lease. What price should it show?");
  const place = placeIn(draft);
  if (horse) draft.claimAll(/\bmy (?:horse|mare|gelding|stallion|filly|colt)\b/);
  // A lease or share price is by the month already.
  if (kind === "horse_lease" || kind === "horse_share") draft.claimAll(/\b(?:a|per) month\b|\/ ?mo\b/);
  for (const pattern of COMMAND) draft.claimAll(pattern);
  const rest = stretches(draft);
  const noun = THINGS.find((w) => w.value === kind)?.pattern;
  const main = noun ? rest.findIndex((piece) => noun.test(piece.toLowerCase())) : -1;
  const reply = draft.answers.title?.trim().replace(/[.!]+$/, "");
  // The title is the thing itself, without "my" or "the" in front.
  const own = rest[main]?.split(" ");
  while (own?.length && EDGE.test(own[0]!)) own.shift();
  const title = reply || asked || (horse ? fromRecord : own?.join(" "));
  if (!title || title.length < TITLE_LEAST || title.length > TITLE_MOST) draft.ask("title", "What should the ad's title be?");
  const description = rest.filter((_, i) => i !== main).join(". ") || undefined;
  if (description && description.length > TEXT_MOST) draft.ask("extra", "That description is too long for an ad. Send a shorter one.");
  return { kind, title, description, ...money, ...place, horse };
}

export const postListing: Spec = {
  key: "post_listing",
  asks: "Post a new marketplace ad",
  words: ["post ad", "list for sale", "new listing", "marketplace ad", "sell"],
  leads: true,
  // A command to advertise something new. Changing an old ad, searches, money spent and reminders are other actions.
  gate: (low) => !/^(?:who|what|when|where|why|how|did|does|do|is|are|was|were|am|should|which|any)\b/.test(low)
    && (/\b(?:post|list|put|make|create|add)\b.*\b(?:ad|listing|for sale|for lease|for adoption|for free|at stud|marketplace|asking|for \$\d)/.test(low) || /\b(?:sell|advertise)\b/.test(low))
    && !/\b(?:sold|pending|relist|reactivate|withdraw|search|alert|expense|remind(?:er)?|calendar|goal|paid|spent)\b|\b(?:take|took|pull)\b.*\bdown\b|\bback (?:up|on)\b|\bput\b.*\bback\b/.test(low),
  fill,
};
