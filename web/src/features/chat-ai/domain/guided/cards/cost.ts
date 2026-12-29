// "How much did it cost?" after a question that was not about money. "It" is the care just asked about, so only that care's
// own cost answers it. When code can't tell which one is meant there is no answer, never another expense.
import { dollars, KIND_LABEL, type ExpenseKind } from "../../../../../../lib/expense-csv.ts";
import { kindLabel } from "../../../../../../lib/care-kinds.ts";
import { longDate } from "../../../../../../lib/care-dates.ts";
import type { Card, CareRecord, Expense, Horse, MyRecords } from "../records.ts";
import { expenseKinds, isFollowUp, topicsIn, type Asked } from "./ask.ts";
import { noun, recordsFor } from "./care-lines.ts";
import { listed, unread } from "./format.ts";
import { narrowIn, vendorsIn } from "./money.ts";
import { withoutVendors } from "./net.ts";
import { horseHref, label, type Ctx } from "./scope.ts";
import { WIDER } from "./topics.ts";
import { TOPIC_WORDS, type Topic } from "./words.ts";

const CENTS = 100;
const COST = /\b(?:cost|costs|costing|price|priced|spend|spent|spending|paid|pay|bills?|charged?|charges|damage|fees?|owed?|set (?:me|us) back)\b/i;
/** "How much was that": a cost, unless what came before is given or measured in amounts. */
const HOW_MUCH = /\bhow much (?:was|were|is|are|did (?:it|that|this|those|they) (?:run|come)|for)\b|\bwhat (?:was|were|is|'s|did) (?:the|it|that|those) (?:total|come to)\b|^\s*(?:(?:and|ok|okay|so|well|then)[\s,]+)*how much\s*\??\s*$/i;
/** "Did I pay for it?" wants a yes or a no, which no record holds. */
const AMOUNT = /\bhow much\b|\bwhat\b|\bwhat'?s\b|\b(?:cost|price|total|bill|fee|damage)\b/i;
const IN_AMOUNTS: Topic[] = ["medication", "feed", "worm"];
const STRETCH = "(?! (?:day|night|morning|week|weekend|month|season|spring|summer|fall|winter|year)\\b)";
/** Points back at the thing just talked about. */
const POINTS = new RegExp(`\\b(?:it|(?:that|this)${STRETCH}|the (?:last |same )?one)\\b`, "i");
/** "What did the vet charge for that": after a trim, no vet bill is the answer. */
const FOR_THAT = /\bfor (?:it|that|this)(?: one)?\s*[?.!]*\s*$/i;
/** Points back at several, or at another one than the one just asked about. */
const NOT_THAT_ONE = /\b(?:those|these|them|they (?:cost|run|come)|(?:were|are) they|both|all|each|every|total|altogether|together|other|others|another|before|after|previous|prior|earlier|first|second|next|usually|normally|average|ever|times?|visits|trims|shots)\b/i;
/** No thing named and nothing pointed at: "what was the bill?", "how much did I pay?" */
const BARE = /^\s*(?:(?:and|ok|okay|so|well|then)[\s,]+)*(?:how much|what|what'?s)\b(?:\s+(?:was|were|is|did|do|does|the|i|we|you|they|he|she|me|us|have|to|cost|price|spend|pay|paid|bill|charged?|damage|fee|owe))*\s*\??\s*$/i;
/** "How much have I spent on her", "what has he cost me": the horse's own total. */
const HORSE_TOTAL = /\b(?:spend|spent|spending)\b.*\bon (?:him|her)\b|\b(?:he|she)(?:'s| has| is)? (?:cost|costing)\b/i;
const SPEND = /\b(?:spend|spent|spending)\b/i;
const LATEST = /\b(?:last|latest|most recent|newest|when (?:was|were|did|has|have|had))\b/i;
const AHEAD = /\b(?:next|due|upcoming|coming up|scheduled|booked|supposed to)\b/i;

export const asksCost = (message: string) => COST.test(message) || HOW_MUCH.test(message);

/** Does the message say what the money was for, or who got it? */
function item(message: string, records: MyRecords): { kinds: ExpenseKind[]; kind: boolean; vendor: boolean } {
  const vendors = vendorsIn(message, records.expenses?.rows ?? []), rest = withoutVendors(message, vendors), kinds = expenseKinds(rest);
  return { kinds, kind: kinds.length > 0 || narrowIn(rest).length > 0 || topicsIn(rest).length > 0, vendor: vendors.length > 0 };
}
export const namesItem = (message: string, records: MyRecords) => { const { kind, vendor } = item(message, records); return kind || vendor; };

const pointsBack = (message: string) => POINTS.test(message) || BARE.test(message) || (NOT_THAT_ONE.test(message) && isFollowUp(message));
/** A cost asked of something the message itself does not name. What that is stands in the message before. */
export const costOfThat = (message: string, records: MyRecords): boolean =>
  asksCost(message) && !HORSE_TOTAL.test(message) && pointsBack(message) && !namesItem(message, records);

/** Is this asking for the cost of the care the message before was about? "And how much was Rocket's?" is, and so is
 *  "what did that trim cost". "What did that hay cost" names a thing of its own. */
export function costOfCareBefore(message: string, saidHorse: boolean, earlier: Asked, records: MyRecords): boolean {
  if (!asksCost(message) || HORSE_TOTAL.test(message) || !(pointsBack(message) || (saidHorse && !SPEND.test(message)))) return false;
  // "And how much was it?" after her weight asks for the weight.
  if (!COST.test(message) && !earlier.topics.length) return false;
  const { kind, vendor } = item(message, records);
  // "Did she get wormed too, and how much was it?" is about the worming, which is not what came before.
  return !kind || vendor || FOR_THAT.test(message) || (!COST.test(message) && topicsIn(message).length > 0) || sameKind(message, earlier, records);
}
function sameKind(message: string, earlier: Asked, records: MyRecords): boolean {
  const theirs = kindsOf(earlier.topics);
  return item(message, records).kinds.every((k) => theirs.includes(k))
    && topicsIn(message).every((t) => earlier.topics.includes(t) || kindsOf([t]).some((k) => theirs.includes(k)));
}

/** After a question about money, a new thing takes the old one's place. A kind after a vendor, or the other way round, could mean
 *  that kind from that vendor or all of it. */
export function swaps(message: string, before: string, records: MyRecords): "new" | "either" | null {
  const mine = item(message, records), theirs = item(before, records);
  if (!mine.kind && !mine.vendor) return null;
  if (mine.kind && mine.vendor) return "new";
  return (mine.kind && theirs.vendor) || (mine.vendor && theirs.kind) ? "either" : "new";
}

const kindsOf = (topics: readonly Topic[]) => topics.flatMap((t) => expenseKinds(TOPIC_WORDS[t][0]!));
const saved = (r: CareRecord) => `"${r.title || kindLabel(r.kind)}"`;
const costOf = (r: CareRecord) => (r.cost === null ? "no cost is written on it" : dollars(Math.round(r.cost * CENTS)));

/** Expenses of the same day and kind that are this horse's or no horse's: said next to the record, never as its cost. */
function sameDay(ctx: Ctx, horse: Horse, topic: Topic, day: string): string {
  const money = ctx.records.expenses, kind = kindsOf([topic])[0];
  if (!money || money.failed || !kind) return "";
  const share = (e: Expense) => (e.splits.length ? e.splits.find((s) => s.animalId === horse.id)?.cents ?? 0 : !e.animalId || e.animalId === horse.id ? e.cents : 0);
  const rows = money.rows.filter((e) => e.date === day && e.kind === kind && share(e) > 0);
  return rows.length ? ` Your money records have this for the same day: ${listed(rows.map((e) =>
    `${dollars(share(e))} marked ${KIND_LABEL[kind]}${e.vendor ? ` to ${e.vendor}` : ""}${e.animalId || e.splits.length ? ` for ${label(ctx, horse)}` : ", not marked for any horse"}`))}.` : "";
}

/** The cost of the care the question before was about, or nothing when that is not one thing for sure.
 *  `ctx` holds that question: its words, its days and the one horse meant. `now` is the message that asks what it cost. */
export function costOfCare(ctx: Ctx, message: string, now: Asked): Card[] {
  const { topics } = ctx.asked, [asked] = topics, [horse] = ctx.horses, care = ctx.records.care;
  if (!care || !asked || !horse || topics.length > 1 || ctx.horses.length > 1 || !ctx.asked.question || now.period || now.numbers.length) return [];
  if (NOT_THAT_ONE.test(message) || vendorsIn(message, ctx.records.expenses?.rows ?? []).length || AHEAD.test(ctx.message)) return [];
  if (!AMOUNT.test(message) || !sameKind(message, ctx.asked, ctx.records)) return [];
  if (!COST.test(message) && IN_AMOUNTS.includes(asked)) return [];
  // Nothing saved as a trim: the answer before gave the newest farrier visit, so that is what "it" is.
  const wide = WIDER[asked], topic = recordsFor(ctx, horse, asked).length || !wide ? asked : wide;
  const name = label(ctx, horse), what = noun(ctx, topic), rows = recordsFor(ctx, horse, topic), newest = rows[0];
  const card = (text: string): Card[] => [{ id: `${asked}-cost`, words: ["cost", "how much", "paid", "price"], asks: `How much did ${name}'s last ${what} cost?`,
    text, about: name, href: horseHref(ctx, "/health") }];
  if (care.failed) return card(unread("care records"));
  // How many there were, or a list of them, is not one.
  if (!newest || (rows.length > 1 && !LATEST.test(ctx.message))) return [];
  const same = rows.filter((r) => r.date === newest.date), when = longDate(newest.date), none = same.every((r) => r.cost === null);
  const text = same.length > 1 ? `${name} has ${same.length} ${what} records on ${when}: ${listed(same.map((r) => `${saved(r)}, ${costOf(r)}`))}.`
    : none ? `No cost is written on ${name}'s last ${what} record, ${saved(newest)} on ${when}.`
      : `The cost written on ${name}'s last ${what} record, ${saved(newest)} on ${when}, is ${costOf(newest)}.`;
  return card(`${text}${none ? sameDay(ctx, horse, topic, newest.date) : ""}`);
}
