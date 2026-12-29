// The safety net: when the word lists miss, the subject the AI named (checked, from a short list) builds the cards instead.
import { fold } from "../pieces/index.ts";
import type { Card, MyRecords } from "../records.ts";
import { on } from "./format.ts";
import { about, label, type Ctx } from "./scope.ts";
import { expenseKinds, type Asked } from "./ask.ts";
import { vendorsIn } from "./money.ts";
import { found } from "./search.ts";
import type { Subject, Topic } from "./words.ts";

/** `probe`: only find out if any subject could be answered. Empty = the subjects the word lists found, only reading past the words they do not know. */
export type Net = { subjects?: readonly Subject[]; topics?: readonly Topic[]; probe?: boolean };

const OWN = /\b(?:my|mine|i|we|our|i've|we've|i'm|we're|us|weve|ive)\b/i;
/** Good manners that say "I" or "my" without meaning anything of theirs. */
const MANNERS = /\b(?:(?:don't|dont|do not) mind (?:my|me) asking|if i (?:may|can|could|might) ask|(?:can|may|could) i ask(?: you)?|i(?: was|'m| am)? (?:just )?(?:wonder|wondering|curious)|i (?:was )?(?:just )?want(?:ed)? to know|let me|help me)\b/gi;
/** Does the message speak of the member's own things? */
export const isOwn = (message: string) => OWN.test(message.replace(MANNERS, " "));

const TO_DO = new RegExp(
  "^\\s*(?:please |pls |hey |ok |okay |can you |could you |will you |would you |go ahead and )*(?:(?:log|add|save|book|mark|enter|tick|cross|strike|scratch|write down|jot down|delete|cancel|change|move)\\b(?! (?:of|for)\\b)"
  + "|(?:put|set|schedule) (?:a|an|the|my|me|him|her|it|this|that|up)\\b)"
  + "|^\\s*(?:i |we )?(?:(?:need|needs|have|ought) to|gotta) (?!know\\b|see\\b|find\\b|check\\b|ask\\b|hear\\b|look\\b)[^?]*$|^\\s*put (?:\\S+ ){1,3}(?:down|on|in)\\b"
  + "|\\b(?:need|want|set|give me|make|get me|like) (?:me )?(?:a |another )?reminders?\\b|\\bremind (?:me|us)\\b|\\bdon'?t let (?:me|us) forget\\b", "i");
/** Asks for something to be done, not told. The actions have already passed on it, and a record card is no answer to it. */
export const toDo = (message: string) => TO_DO.test(message);

const MONEY = /\b(?:paid|pay|handed|gave|give|spent|how much|owe|bill|bills|charged)\b/i;
const EVERYTHING = /\b(?:all|everything|total|altogether)\b/i;

/** The message without the vendors' own names. */
export const withoutVendors = (message: string, vendors: readonly string[]) =>
  vendors.reduce((left, v) => left.toLowerCase().replaceAll(v.toLowerCase(), " "), message);

/** Everything paid to one vendor of theirs: the vendor sets the total, so the kinds it was for do not matter.
 *  "Paid to Cedar Feed & Supply" names no kind either: the "feed" is part of the name, and they may have bought tack there. */
export function forVendor(asked: Asked, message: string, records: MyRecords): Asked {
  const vendors = MONEY.test(message) ? vendorsIn(message, records.expenses?.rows ?? []) : [];
  if (!vendors.length) return asked;
  if (EVERYTHING.test(message)) return { ...asked, subjects: ["money"], topics: [], moneyKind: null, mixed: false };
  const rest = withoutVendors(message, vendors);
  if (!asked.subjects.includes("money") || rest === message) return asked;
  const kinds = expenseKinds(rest);
  return { ...asked, moneyKind: kinds[0] ?? null, mixed: kinds.length > 1 };
}

/** What was asked, with the subject the AI named. */
export function widened(asked: Asked, net: Net): Asked {
  if (!net.subjects) return asked;
  const topics = net.topics ?? [], both = asked.topics.filter((t) => topics.includes(t));
  return { ...asked, subjects: [...net.subjects], topics: both.length ? both : [...topics], moneyKind: net.subjects.includes("money") ? asked.moneyKind : null };
}

const PER_HORSE: Subject[] = ["care", "details", "vitals", "rides", "calendar", "goals", "money"];

/** A word we do not know, standing where a horse's name would: "when was thunder wormed", "Dusty and thunder". */
export function maybeHorse(message: string, strange: readonly string[], named: boolean, asked: Asked): boolean {
  if (!asked.subjects.some((s) => PER_HORSE.includes(s)) && !named) return false;
  const low = fold(message), lead = named ? "and|or|plus|&" : "was|is|did|does|has|had|for|of|on|and|about|with|when's|how's|is";
  return strange.some((w) => new RegExp(`(?:^|\\s)(?:${lead}) ${w}(?:'?s)?(?![\\p{L}])`, "u").test(low) || (!named && new RegExp(`\\b${w}'?s \\p{L}`, "u").test(low) && low.includes(`${w}'s`)));
}

/** Unknown words that say what the money went on or to ("on snacks", "gave Rusty"). A total must not leave them out. */
export const paidFor = (message: string, words: readonly string[]) =>
  words.filter((w) => new RegExp(`\\b(?:to|for|on|at|with|from|paid|pay|gave|give|given|owe|handed|the|a|my|our) (?:\\p{L}+ )?${w}`, "u").test(fold(message)));

/** The unknown words the ride log itself uses. */
export const inRides = (records: MyRecords, words: readonly string[]) =>
  words.filter((w) => (records.rides?.rows ?? []).some((l) => found(`${l.what ?? ""} ${l.notes ?? ""}`, w)));

/** Run times and placings have no place in the ride log. Says so, with the last note in case it was written there. */
export function notStored(ctx: Ctx): Card {
  const ids = new Set(ctx.horses.map((h) => h.id)), rides = ctx.records.rides;
  const last = rides && !rides.failed && !rides.cut ? rides.rows.filter((l) => l.notes && l.on_date <= ctx.today && (!ctx.named || (l.animal_id && ids.has(l.animal_id))))
    .sort((a, b) => b.on_date.localeCompare(a.on_date))[0] : undefined;
  const horse = last && ctx.records.horses.rows.find((h) => h.id === last.animal_id);
  return { id: "rides-not-stored", words: ["time", "times", "clock", "place"], asks: "What was the run time or placing?", about: about(ctx), href: "/ride",
    text: `The ride log has no place for run times or placings, so I can't give one.${last ? ` The newest note written there${horse ? ` for ${label(ctx, horse)}` : ""} is from ${on(last.on_date, ctx.today)}: "${last.notes}".` : ""}` };
}
