// Every finished answer that could fit one message, built from the member's own records. null = not about their records.
import { describedHorses, horsesIn, type Span } from "../../../../../core/ai/guided/index.ts";
import { nameOf, type Card, type Horse, type MyRecords } from "../records.ts";
import { FOLLOW_OPEN, followsOn, isFollowUp, readAsk, withBefore, type Asked } from "./ask.ts";
import { calendarCards } from "./calendar.ts";
import { careCards } from "./care.ts";
import { joined, unread } from "./format.ts";
import { breedsIn, detailCards, myHorseCards } from "./horses.ts";
import { moneyCards } from "./money.ts";
import { goalCards, rideCards } from "./rides.ts";
import { label, type Ctx } from "./scope.ts";
import { mentioned, searchable, searchCards } from "./search.ts";
import { stockCards, tagsIn } from "./stock.ts";
import { tidy } from "./tidy.ts";
import { unknownWords } from "./unknown.ts";
import { vitalsCards } from "./vitals.ts";
import { VOCABULARY, type Subject } from "./words.ts";
import { worried } from "./worry.ts";

const COMMON = VOCABULARY.filter((w) => !w.includes(" "));
const PERSON = /\b(?:he|she|him|her|his|hers)\b/i;
const OWN = /\b(?:my|mine|i|we|our|i've|we've|i'm)\b/i;
/** A question about horses in general, not one of theirs. */
const GENERAL = /\b(?:can|do|does|are|is|will|would|should) (?:a |an )?horses?\b(?! (?:i|we)\b)|\b(?:a|an) horse\b|(?<!\b(?:which|my|the|our|all|these|those|many) )\bhorses (?:can|see|sleep|eat|have|are|get|need)\b/i;
/** "My neighbor's horse": somebody else's, so their records have nothing to do with it. */
const THEIRS = /\b(?:neighbou?r|friend|buddy|sister|brother|trainer|boarder)(?:'s|s'|s)? (?:horse|pony|mare|gelding|stallion|colt|filly)\b/i;
export const WHICH = "which-horse";

const BUILD: Record<Exclude<Subject, "money">, (ctx: Ctx) => Card[]> = {
  care: careCards, calendar: (ctx) => (ctx.asked.topics.length ? [] : calendarCards(ctx)), vitals: vitalsCards,
  rides: rideCards, goals: goalCards, stock: stockCards, horses: myHorseCards, details: detailCards,
};

const PER_HORSE: Subject[] = ["care", "details", "vitals", "rides"];
const SEXES = ["mare", "gelding", "stallion", "colt", "filly"];

/** The group a plural names, or null when none is. "unsure" when a detail is missing and one could belong. */
function groupIn(message: string, rows: readonly Horse[]): Horse[] | "unsure" | null {
  const sex = SEXES.find((s) => new RegExp(`\\b${s === "filly" ? "fillies" : `${s}s`}\\b`, "i").test(message));
  const breeds = breedsIn(message, rows).filter((b) => new RegExp(`\\b${b}s\\b`, "i").test(message));
  if (!sex && !breeds.length) return null;
  if (rows.some((h) => (sex && (!h.sex || h.sex === "unknown")) || (breeds.length && !h.breed))) return "unsure";
  const found = rows.filter((h) => (!sex || h.sex === sex) && (!breeds.length || breeds.includes(h.breed?.trim() ?? "")));
  return found.length ? found : "unsure";
}

export function namedIn(message: string, records: MyRecords) {
  const found = horsesIn(message, records.horses.rows, COMMON);
  const names: Span[] = [...found.found, ...found.unclear];
  const described = describedHorses(message, records.horses.rows, names);
  const horses = [...new Set([...found.found, ...described.found].map((f) => f.horse).concat(found.unclear.flatMap((u) => (u.horses.length > 1 ? u.horses : []))))];
  const spans: Span[] = [...names, ...described.found, ...described.unclear];
  // One horse whose name is also an everyday word, used in a way that could be either.
  return { horses, spans, doubt: found.unclear.some((u) => u.horses.length === 1), which: described.unclear[0]?.horses };
}

/** Several horses fit what was said: ask, naming them. */
function whichCard(records: MyRecords, pool: Horse[]): Card {
  const ctx = { records } as Ctx, names = pool.map((h) => label(ctx, h));
  return { id: WHICH, words: [], asks: "Which horse do you mean?", about: "horses", href: "/horses/manage",
    text: `Which horse do you mean: ${names.length === 2 ? names.join(" or ") : joined(names).replace(/ and ([^,]*)$/, " or $1")}?` };
}

export function cardsFor(raw: string, records: MyRecords, today: string, tz: string, rawBefore = "", emergency: readonly string[] = []): Card[] | null {
  if (worried(raw, emergency)) return null;
  if (records.horses.failed) {
    return [{ id: "horses-unread", words: [], asks: "Any question about my records", text: unread("horse records"), href: "/horses/manage", about: "horses" }];
  }
  const message = tidy(raw, records.horses.rows), before = tidy(rawBefore, records.horses.rows);
  if (worried(message, emergency)) return null;
  const now = namedIn(message, records), first = readAsk(message, today);
  const saidHorse = now.horses.length > 0 || now.which !== undefined;
  if (!saidHorse && (THEIRS.test(message) || (!OWN.test(message) && GENERAL.test(message)))) return null;
  const follows = before !== "" && followsOn(message, first, saidHorse) && !worried(before, emergency);
  const prior = follows ? namedIn(before, records) : null;
  const asked: Asked = follows ? withBefore(first, readAsk(before, today), FOLLOW_OPEN.test(message), message) : first;
  if (now.which && !now.horses.length) {
    return now.which.length > 1 && asked.subjects.length ? [whichCard(records, now.which)] : [];
  }
  // A word no card knows may be a horse that is not theirs, a detail no card answers, or something their records say.
  const mine = unknownWords(message, now.spans, first, records);
  const theirs = prior && !now.horses.length ? unknownWords(before, prior.spans, readAsk(before, today), records) : null;
  const strange = [...new Set([...mine.words, ...(theirs && (mine.words.length || isFollowUp(message)) ? theirs.words : [])])];
  const searching = strange.length > 0 && strange.every((w) => searchable(w) && mentioned(records, w))
    && (now.horses.length > 0 || follows || OWN.test(message));
  if (!searching && (mine.name || theirs?.name)) return null;
  if ((!searching && (strange.length || theirs?.words.length)) || asked.unreadable || now.doubt || (prior?.doubt && !now.horses.length)) return [];
  if (asked.numbers.length && !(asked.subjects.includes("stock") && asked.numbers.length <= tagsIn(message, records.stock?.rows ?? []).length)) return [];
  // "My mares", "my Morgans": only those, so the answer is never wider than the question.
  const group = now.horses.length || !asked.subjects.some((s) => PER_HORSE.includes(s)) ? null : groupIn(message, records.horses.rows);
  if (group === "unsure") return [];
  const chosen = now.horses.length ? now.horses : group ?? prior?.horses ?? [];
  const named = chosen.length > 0, horses = named ? chosen : records.horses.rows;
  if (!named && horses.length > 1 && PERSON.test(message)) return [];
  // "When is it due?" with nothing before it to say what "it" is.
  if (!prior && !named && !asked.topics.length && /\bit\b/i.test(message) && !/\bit (?:been|is)\b/i.test(message)) return [];
  const ctx: Ctx = { records, asked, today, tz, message: follows ? `${message} ${first.topics.length ? "" : before}` : message, horses, named };
  if (searching) {
    const inMoney = asked.subjects.includes("money") && strange.every((w) => mentioned({ horses: records.horses, expenses: records.expenses }, w));
    // "Trailer bearings" is not a hauling cost: a category only stays when the expenses with these words are in it.
    const kind = asked.moneyKind, kept = kind && (records.expenses?.rows ?? []).some((e) => e.kind === kind
      && strange.every((w) => mentioned({ horses: records.horses, expenses: { rows: [e], failed: false, cut: false, start: e.date, end: e.date } }, w)));
    const money = { ...ctx, asked: { ...asked, moneyKind: kept ? kind : null } };
    return [...searchCards(ctx, strange), ...(inMoney ? moneyCards(money, strange) : [])];
  }
  // With no horse on the list, only the parts that need none can answer.
  // "Number 42" on the stock list is stock, whatever else "runs" could mean.
  const tagged = asked.subjects.includes("stock") && tagsIn(message, records.stock?.rows ?? []).length > 0;
  // "Which horses are behind" asks about the dates, not for the list of horses.
  const listed = asked.subjects.some((s) => s !== "horses") ? asked.subjects.filter((s) => s !== "horses") : asked.subjects;
  const subjects = (tagged ? ["stock" as const] : listed).filter((s) => horses.length || !["care", "details", "vitals"].includes(s));
  return subjects.flatMap((s) => (s === "money" ? moneyCards(ctx) : BUILD[s](ctx)));
}

/** For the loader: every horse a message could be about. */
export const horsesMeant = (message: string, records: MyRecords): Horse[] => {
  const said = namedIn(tidy(message, records.horses.rows), records);
  return [...new Set([...said.horses, ...(said.which ?? [])])].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
};
