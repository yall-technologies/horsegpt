// Every finished answer that could fit one message, built from the member's own records. null = not about their records.
import { describedHorses, horsesIn, type Span } from "../pieces/index.ts";
import { nameOf, type Card, type Horse, type MyRecords } from "../records.ts";
import { expenseKinds, FOLLOW_OPEN, followsOn, isFollowUp, ONE_BEFORE, readAsk, withBefore, type Asked } from "./ask.ts";
import { wantsAdvice } from "./advice.ts";
import { calendarCards } from "./calendar.ts";
import { careCards } from "./care.ts";
import { costOfCare, costOfCareBefore, costOfThat, namesItem, swaps } from "./cost.ts";
import { joined, unread } from "./format.ts";
import { breedsIn, detailCards, myHorseCards } from "./horses.ts";
import { moneyCards, vendorsIn } from "./money.ts";
import { goalCards, rideCards } from "./rides.ts";
import { label, type Ctx } from "./scope.ts";
import { forVendor, isOwn, inRides, maybeHorse, notStored, paidFor, toDo, widened, withoutVendors, type Net } from "./net.ts";
import { changesIt, mentioned, noMention, searchable, searchCards } from "./search.ts";
import { MOST, stockCards, tagsIn } from "./stock.ts";
import { THEIRS } from "./theirs.ts";
import { tidy } from "./tidy.ts";
import { withTitleHorses } from "./title-horses.ts";
import { strayTime, unknownWords } from "./unknown.ts";
import { vitalsCards } from "./vitals.ts";
import { VOCABULARY, type Subject } from "./words.ts";
import { worried } from "./worry.ts";

const COMMON = VOCABULARY.filter((w) => !w.includes(" "));
const PERSON = /\b(?:he|she|him|her|his|hers)\b/i;
const KIND_OF_HORSE = "(?:horses?|mares?|geldings?|stallions?|colts?|foals?|fill(?:y|ies)|pon(?:y|ies))";
/** "How long is a mare pregnant", "a good heel horse": no horse of theirs. */
const ANY_HORSE = new RegExp(`\\b(?:a|an|any) (?:[\\p{L}-]+ ){0,3}?${KIND_OF_HORSE}\\b|\\bdifference between\\b|\\bshould (?:a|an|you|one|someone|people)\\b|\\bis it true\\b|\\bwhat does [\\p{L} ]+ mean\\b`, "iu");
/** A question about horses in general, not one of theirs. */
const GENERAL = /\b(?:can|do|does|are|is|will|would|should) (?:a |an )?horses?\b(?! (?:i|we)\b)|\b(?:a|an) horse\b|(?<!\b(?:which|what|my|the|our|all|these|those|many) )\bhorses (?:can|see|sleep|eat|have|are|get|need)\b/i;
/** "My neighbor wormed all theirs." */
export const THEIR_OWN = /\b(?:neighbou?rs?|friends?|buddy|sister|brother|cousin|uncle|aunt|guy|lady|boarders?)\b.*\b(?:theirs|their|his own|her own|hers)\b/i;
/** "The vet and Cedar Mill" is two totals. One of vet bills from Cedar Mill leaves both out. */
const KIND_AND_VENDOR = /\b(?:and|plus|or|also)\b|&|,/i;
export const WHICH = "which-horse";

const BUILD: Record<Exclude<Subject, "money">, (ctx: Ctx) => Card[]> = {
  care: careCards, calendar: (ctx) => (ctx.asked.topics.length ? [] : calendarCards(ctx)), vitals: vitalsCards,
  rides: rideCards, goals: goalCards, stock: stockCards, horses: myHorseCards, details: detailCards,
};

const PER_HORSE: Subject[] = ["care", "details", "vitals", "rides"];
/** A foal on the way, not the year a horse was foaled. */
const FOALING = /\b(?:to|will|going to|gonna|she|due to) foal\b|\bfoaling\b|\b(?:in|have (?:her|the)|the) foal\b/i;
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

/** After these, a name that is also a plain word ("has penny lost weight") is the horse, unless the word is one the cards read. */
const LEADS = /\b(?:has|had|have|is|are|were|can|when's|how's|who's|what's|old|gave|gets?|got)\s+$/i;
const COMMON_NAMES = new Set([...COMMON, "may", "march", "will", "second"]);

export function namedIn(message: string, records: MyRecords) {
  const found = horsesIn(message, records.horses.rows, COMMON);
  const names: Span[] = [...found.found, ...found.unclear];
  const described = describedHorses(message, records.horses.rows, names);
  const horses = [...new Set([...found.found, ...described.found].map((f) => f.horse).concat(found.unclear.flatMap((u) => (u.horses.length > 1 ? u.horses : []))))];
  const spans: Span[] = [...names, ...described.found, ...described.unclear];
  // One horse whose name is also an everyday word, used in a way that could be either.
  const doubtful = found.unclear.filter((u) => u.horses.length === 1);
  const sure = doubtful.filter((u) => LEADS.test(message.slice(0, u.from)) && !COMMON_NAMES.has(u.said.toLowerCase()));
  return { horses: [...new Set([...horses, ...sure.map((u) => u.horses[0]!)])], spans, doubt: doubtful.length > sure.length, which: described.unclear[0]?.horses };
}

/** Several horses fit what was said: ask, naming them. */
function whichCard(records: MyRecords, pool: Horse[]): Card {
  const ctx = { records } as Ctx, names = pool.map((h) => label(ctx, h));
  return { id: WHICH, words: [], asks: "Which horse do you mean?", about: "horses", href: "/horses/manage",
    text: `Which horse do you mean: ${names.length === 2 ? names.join(" or ") : joined(names).replace(/ and ([^,]*)$/, " or $1")}?` };
}

export function cardsFor(raw: string, read: MyRecords, today: string, tz: string, rawBefore = "", emergency: readonly string[] = [], net?: Net): Card[] | null {
  const records = withTitleHorses(read);
  if (worried(raw, emergency) || toDo(raw)) return null;
  if (records.horses.failed) {
    return [{ id: "horses-unread", words: [], asks: "Any question about my records", text: unread("horse records"), href: "/horses/manage", about: "horses" }];
  }
  const message = tidy(raw, records.horses.rows), before = tidy(rawBefore, records.horses.rows);
  if (worried(message, emergency) || wantsAdvice(message)) return null;
  const now = namedIn(message, records);
  let first = forVendor(readAsk(message, today, net?.subjects), message, records);
  if (strayTime(message, [...now.spans, ...first.spans], records)) first.unreadable = true;
  const saidHorse = now.horses.length > 0 || now.which !== undefined;
  if (!saidHorse && (THEIRS.test(message) || THEIR_OWN.test(message) || (!isOwn(message) && (GENERAL.test(message) || ANY_HORSE.test(message))))) return null;
  const follows = before !== "" && (followsOn(message, first, saidHorse) || costOfThat(message, records)) && !worried(before, emergency);
  const prior = follows ? namedIn(before, records) : null;
  const earlier = readAsk(before, today);
  if (prior && strayTime(before, [...prior.spans, ...earlier.spans], records)) earlier.unreadable = true;
  // "And fuel?" after what was spent on hay asks about money too, so its words are read as kinds of cost.
  if (follows && !first.subjects.length && earlier.subjects.includes("money")) {
    const kinds = expenseKinds(message);
    if (kinds.length) first = { ...first, subjects: ["money"], moneyKind: kinds[0]!, mixed: kinds.length > 1 };
  }
  const said: Asked = follows ? withBefore(first, earlier, FOLLOW_OPEN.test(message), message, today) : first;
  const asked = net ? widened(said, net) : said;
  // "The year before" what? With no stretch to count back from, nothing is read.
  if (ONE_BEFORE.test(message) && !asked.period) return [];
  if (now.which && !now.horses.length) {
    return now.which.length > 1 && asked.subjects.length ? [whichCard(records, now.which)] : [];
  }
  // A word no card knows may be a horse that is not theirs, a detail no card answers, or something their records say.
  const mine = unknownWords(message, now.spans, first, records);
  const theirs = prior && !now.horses.length ? unknownWords(before, prior.spans, readAsk(before, today), records) : null;
  const theirsUnknown = prior !== null && unknownWords(before, prior.spans, earlier, records).words.length > 0;
  const foal = FOALING.test(message) ? ["foal"] : [];
  const strange = [...new Set([...foal, ...mine.words, ...(theirs && (mine.words.length || isFollowUp(message)) ? theirs.words : [])])];
  // "The month before" was read as days already.
  if (follows && ONE_BEFORE.test(message) && strange.includes("before")) strange.splice(strange.indexOf("before"), 1);
  // The safety net reads past words it does not know, but never past one that could be another horse or that changes what is asked.
  if (net && (strange.some(changesIt) || maybeHorse(message, strange, now.horses.length > 0, asked))) return [];
  const known = strange.filter((w) => searchable(w) && mentioned(records, w));
  const searching = !net && strange.length > 0 && strange.every((w) => searchable(w) && mentioned(records, w))
    // A day with it ("the jackpot this weekend") points at their own records too: only what stands on those days is quoted.
    && (now.horses.length > 0 || follows || isOwn(message) || first.period !== null);
  if (!searching && (mine.name || theirs?.name)) return null;
  if ((!searching && !net && (strange.length || theirs?.words.length)) || asked.unreadable || asked.mixed || now.doubt || (prior?.doubt && !now.horses.length)) return [];
  if (asked.numbers.length && !(asked.subjects.includes("stock") && asked.numbers.length <= tagsIn(message, records.stock?.rows ?? []).length)) return [];
  if (follows && !searching) {
    // "How much did it cost?" and then "and Pep's?": what "it" was stands further back than can be read here.
    if (costOfThat(before, records)) return [];
    const bought = earlier.subjects.includes("money") || (!earlier.topics.length && (namesItem(before, records) || theirsUnknown));
    if (!bought && costOfCareBefore(message, saidHorse, earlier, records)) {
      const horses = now.horses.length ? now.horses : prior!.horses.length ? prior!.horses : records.horses.rows;
      return net || earlier.unreadable || earlier.mixed || prior!.doubt || prior!.which || theirsUnknown ? []
        : costOfCare({ records, asked: earlier, today, tz, message: before, horses, named: true }, message, first);
    }
  }
  // "And fuel?" after hay is only the fuel.
  const swapped = follows && asked.subjects.includes("money") && earlier.subjects.includes("money") ? swaps(message, before, records) : null;
  if (swapped === "either") return [];
  const paidTo = asked.moneyKind ? vendorsIn(message, records.expenses?.rows ?? []) : [];
  // The "&" in a vendor's own name joins nothing.
  if (paidTo.length && KIND_AND_VENDOR.test(withoutVendors(message, paidTo))) return [];
  // "My mares", "my Morgans": only those, so the answer is never wider than the question.
  const group = now.horses.length || !asked.subjects.some((s) => PER_HORSE.includes(s)) ? null : groupIn(message, records.horses.rows);
  if (group === "unsure") return [];
  const chosen = now.horses.length ? now.horses : group ?? prior?.horses ?? [];
  const named = chosen.length > 0, horses = named ? chosen : records.horses.rows;
  function ctxFor(): Ctx {
    return { records, asked, today, tz, message: follows ? `${message} ${first.topics.length || swapped ? "" : before}` : message, horses, named };
  }
  if (!named && horses.length > 1 && PERSON.test(message)) return [];
  if (asked.notStored) return named || isOwn(message) ? [notStored(ctxFor())] : [];
  // "When is it due?" with nothing before it to say what "it" is.
  if (!prior && !named && !asked.topics.length && /\b(?<!\b(?:all|any|some|most|much|none|rest) of )it\b/i.test(message) && !/\bit (?:been|is)\b/i.test(message)) return [];
  const ctx = ctxFor();
  // "The most" is only answered by a card that sets them side by side.
  const most = MOST.test(message) && !asked.subjects.includes("stock");
  if (most && !asked.subjects.includes("money")) return [];
  if (net?.probe) return [{ id: "probe", words: [], asks: "", text: "", href: "", about: "" }];
  if (searching) {
    const inMoney = asked.subjects.includes("money") && strange.every((w) => mentioned({ horses: records.horses, expenses: records.expenses }, w));
    // "Trailer bearings" is not a hauling cost: a category only stays when the expenses with these words are in it.
    const kind = asked.moneyKind, kept = kind && (records.expenses?.rows ?? []).some((e) => e.kind === kind
      && strange.every((w) => mentioned({ horses: records.horses, expenses: { rows: [e], failed: false, cut: false, start: e.date, end: e.date } }, w)));
    const money = { ...ctx, asked: { ...asked, moneyKind: kept ? kind : null } };
    return [...searchCards(ctx, strange), ...(inMoney ? moneyCards(money, strange) : []),
      ...(asked.subjects.includes("rides") && inRides(records, strange).length === strange.length ? rideCards(ctx, strange) : [])];
  }
  // With no horse on the list, only the parts that need none can answer.
  // "Number 42" on the stock list is stock, whatever else "runs" could mean.
  const tagged = asked.subjects.includes("stock") && tagsIn(message, records.stock?.rows ?? []).length > 0;
  // "Which horses are behind" asks about the dates, not for the list of horses.
  const listed = asked.subjects.some((s) => s !== "horses") ? asked.subjects.filter((s) => s !== "horses") : asked.subjects;
  // Cattle runs belong to no horse. With no timed run in the ride log, "how many runs" can only mean the cattle.
  const runs = !tagged && listed.includes("rides") && listed.includes("stock"), cattle = Boolean(records.stockUse?.rows.length) && !named;
  const timed = records.rides?.rows.some((l) => l.kind === "run");
  const either = runs ? listed.filter((s) => (s === "stock" ? cattle : s === "rides" ? !cattle || timed : true)) : listed;
  const subjects = (tagged ? ["stock" as const] : either).filter((s) => horses.length || !["care", "details", "vitals"].includes(s));
  // A total only of the thing named, or no total.
  const things = net && subjects.includes("money") && !vendorsIn(message, records.expenses?.rows ?? []).length ? paidFor(message, strange) : [];
  const spent = () => (things.every((w) => mentioned({ horses: records.horses, expenses: records.expenses }, w)) ? moneyCards(ctx, things) : []);
  if (most) return spent().filter((c) => /^money-(?:horses|kinds)-/.test(c.id));
  const built = subjects.flatMap((s) => (s === "money" ? spent() : s === "rides" ? rideCards(ctx, inRides(records, strange)) : s === "goals" ? goalCards(ctx, strange) : BUILD[s](ctx)));
  return net && known.length ? [...built, ...searchCards(ctx, known)] : built;
}

/** Some of the unknown words stand in this horse's records and some do not. The records are quoted, with what was not followed
 *  said out loud. It claims no total and no "none", so it can't be wrong about what was left out. */
export function partlyRead(raw: string, records: MyRecords, today: string, tz: string): Card[] {
  const message = tidy(raw, records.horses.rows), now = namedIn(message, records), asked = readAsk(message, today);
  if (!now.horses.length || now.doubt || asked.unreadable || asked.mixed || asked.notStored || strayTime(message, [...now.spans, ...asked.spans], records)) return [];
  const { words, name } = unknownWords(message, now.spans, asked, records);
  const known = words.filter((w) => searchable(w) && mentioned(records, w)), rest = words.filter((w) => !known.includes(w));
  if (name || !known.length || maybeHorse(message, rest, true, asked)) return [];
  const quoted = [...rest.map((w) => `"${w}"`), ...asked.numbers.map((n) => `"${n}"`)];
  const left = `${quoted.length ? ` I did not follow ${joined(quoted)}.` : ""}`;
  return searchCards({ records, asked: { ...asked, topics: [] }, today, tz, message, horses: now.horses, named: true }, known)
    .map((card) => ({ ...card, text: `${card.text}${left}` }));
}

/** For words that stand nowhere in the records, or null when that can't be said for sure. "I did not find it" is a claim about
 *  the question, so every word that narrows it has to be `understood`, and nothing else in it may be left unread. */
export function noMentionCard(raw: string, records: MyRecords, today: string, tz: string, understood: (word: string) => boolean): Card | null {
  const message = tidy(raw, records.horses.rows), now = namedIn(message, records), asked = readAsk(message, today);
  if (!now.horses.length || now.doubt || asked.unreadable || asked.mixed || asked.numbers.length || strayTime(message, [...now.spans, ...asked.spans], records)) return null;
  const { words, name } = unknownWords(message, now.spans, asked, records);
  if (name || !words.length || words.some((w) => !understood(w) || !searchable(w) || changesIt(w)) || maybeHorse(message, words, true, asked)) return null;
  return noMention({ records, asked, today, tz, message, horses: now.horses, named: true }, words);
}

/** For the loader: every horse a message could be about. */
export const horsesMeant = (message: string, records: MyRecords): Horse[] => {
  const said = namedIn(tidy(message, records.horses.rows), records);
  return [...new Set([...said.horses, ...(said.which ?? [])])].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
};
