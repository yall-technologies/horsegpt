import { taken } from "../../pieces/index.ts";
import type { Draft } from "../draft.ts";
import { careEvent, money, notSpent, pastRecord, spending } from "../gates.ts";
import { everyHorse, horseName, label } from "../horse.ts";
import { exact, oneOf, replyNumber } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";

const MOST = 1_000_000, LEAST_BARE = 20;
const said = (value: string, words: string) => ({ value, pattern: new RegExp(`\\b(?:${words})\\b`) });
// Words for each kind in lib/expense-csv.ts.
const KINDS = [
  said("vet", "vet|veterinarian|vet bill"), said("farrier", "farrier|shoeing|shoes|trim|reset"), said("dental", "dental|dentist|teeth|float"),
  said("feed", "feed|hay|grain|alfalfa|(?:cattle |range )?cubes|pellets|beet pulp|oats|mineral|salt blocks?"), said("supplements", "supplements?"), said("bedding", "bedding|shavings|sawdust"), said("board", "board|boarding"),
  said("training", "training|trainer"), said("entries", "entry fees?|entries|entry"), said("fuel", "fuel|gas|diesel"), said("hauling", "hauling|trailering"),
  said("equipment", "equipment|tack|saddle|bridle"), said("insurance", "insurance"), said("breeding", "breeding|stud fee"), said("staff", "staff|wages"),
  said("other", "other"),
];
const WHAT = "What was it for: vet, farrier, feed, board, fuel, entries, or something else?";
const VENDOR = /\b(?:at|from|to|[Pp]aid) (?:the )?((?:Dr\. ?)?\p{Lu}[\p{L}\p{N}'&-]*(?: (?:\p{Lu}[\p{L}\p{N}'&-]*|&))*)/gu;
const BEFORE_AMOUNT = /\b(?:put(?: down)?|log|add|record|paid(?: (?:the )?(?:farrier|vet|dentist|trainer))?|spent|cost|costs|charged|expense(?: of)?|bill(?: was| of)?)(?: (?:me|us|was))?\s*\$?$/;

/** A name with capitals after "at", "from", "to" or "paid". */
function vendorIn(draft: Draft): string | undefined {
  for (const match of draft.message.matchAll(VENDOR)) {
    const name = match[1]!, from = match.index + match[0].length - name.length, span = { from, to: from + name.length };
    if (taken(span, draft.used) || /^(?:The|A|An|My)$/.test(name)) continue;
    draft.take(span);
    return name;
  }
  return undefined;
}

// A shop said in small letters after "at": "at shell today".
const PLACE = /\bat ((?!(?:the|my|a|home|night|noon|\d)\b)[a-z][a-z'&-]+(?: (?!(?:today|yesterday|this|last|on|for)\b)[a-z][a-z'&-]+){0,2}?)(?=\s*(?:$|[.,;!]|today\b|yesterday\b|this\b|last\b|on\b|for\b))/;

function placeIn(draft: Draft): string | undefined {
  const name = draft.find(PLACE)[0]?.part(1);
  if (name) draft.take(name);
  return name?.text;
}

// How much of it was bought. It goes in the notes.
const QUANTITY = /\b\d+ (?:bales?|bags?|sacks?|buckets?|gallons?|tons?|rolls?|blocks?)\b/;

/** Narrower than the kind it is saved as. Kept in the notes, so "how much did I spend on hay" finds it later. */
const NARROW = /\b(?:hay|grain|alfalfa|oats|beet pulp|pellets|shavings|sawdust|diesel|saddle|bridle)\b/;

const BOUGHT = /\b(?:paid|spent|bought|(?:wrote|cut) (?:[a-z]+ )?a check)\b/;
const CUBES = /\b(?:cattle|range|alfalfa) cubes\b/;

function amountIn(draft: Draft): number {
  const given = replyNumber(draft, "amount"), plain = draft.numbers().filter((n) => n.unit === null);
  // "Wrote a check for hay 875": money plainly spent, and one bare figure closing the line.
  const found = draft.numbers().filter((n) => n.unit === "money" || (n.unit === null && BEFORE_AMOUNT.test(draft.low.slice(0, n.from))));
  const closing = plain.length === 1 && plain[0]!.value >= LEAST_BARE && !/\bin\s*$/.test(draft.low.slice(0, plain[0]!.from)) && BOUGHT.test(draft.low) && !draft.message.slice(plain[0]!.to).replace(/[.!\s]/g, "") ? plain[0]! : null;
  if (!found.length && closing && !draft.numbers().some((n) => n.unit === "money")) found.push(closing);
  if (given !== undefined) draft.take(...found, ...draft.numbers());
  else {
    if (found.length !== 1) draft.ask("amount", found.length ? "I see more than one amount. What was the total?" : "How much was it?");
    if (/^\s*(?:each|apiece|a piece|a bale|a bag|per\b|a month|a week)/.test(draft.low.slice(found[0]!.to))) draft.ask("amount", "What was the total you paid?");
    exact(draft, found[0]!, "amount");
    draft.take(found[0]!);
  }
  const amount = given ?? found[0]!.value;
  return amount > 0 && amount <= MOST ? amount : draft.ask("amount", "How much was it?");
}

function fill(draft: Draft): Args {
  if (draft.find(/\b(?:split|half|owe|owes|will|going to|gonna|next|tomorrow|estimate|quote)\b/).length) {
    draft.ask("extra", "I can only record money you already spent, as one total. Say what you paid.");
  }
  const payer = /\b(\p{Lu}\p{Ll}+) paid\b/u.exec(draft.message)?.[1];
  if (payer && !/^(?:I|We|And|Just|Already)$/.test(payer)) draft.ask("extra", "I can only record money you paid yourself. If you paid it, say \"I paid\" and the amount.");
  const both = everyHorse(draft.message, draft.horses).found.map((f) => label(f.horse));
  if (new Set(both).size > 1) {
    const sum = draft.numbers().map((n) => draft.slice(n))[0] ?? "that";
    draft.ask("extra", `Is ${sum} for each of ${[...new Set(both)].join(" and ")}, or the total split between them, and what was it for?`);
  }
  draft.claimAll(/\bput\b(?= \$?\d[\d,.]* down\b)/);
  const horse = horseName(draft, false);
  const date = dayIn(draft, "past", { question: "What day did you pay?" });
  const vendor = vendorIn(draft) ?? placeIn(draft);
  const bought = [draft.claim(QUANTITY)?.text, draft.find(CUBES)[0]?.text ?? draft.find(NARROW)[0]?.text].filter(Boolean).join(" ") || undefined;
  const amount = amountIn(draft);
  draft.claimAll(/\$|\b(?:paid|spent|expense|bill|receipt|bought|cost|charged|put down|down(?= (?:for|on)\b)|log|record|(?:wrote|cut) (?:[a-z]+ )?a check)\b/);
  const kind = oneOf(draft, KINDS, "kind", WHAT) ?? draft.ask("kind", WHAT);
  return { amount, kind, date, vendor, horse, notes: bought };
}

export const addExpense: Spec = {
  key: "add_expense",
  asks: "Record money that was spent",
  words: ["paid", "spent", "expense", "bill", "receipt", "cost"],
  gate: (low) => pastRecord(low) && !notSpent(low) && (spending(low) || money(low)) && !careEvent(low),
  notes: { key: "notes", most: 500 },
  horseOptional: true,
  fill,
};
