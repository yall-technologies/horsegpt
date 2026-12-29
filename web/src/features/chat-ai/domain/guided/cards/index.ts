// Every finished answer that could fit one message, built from the member's own records. null = not about their records.
import { horsesIn, type Span } from "../../../../../core/ai/guided/index.ts";
import type { Card, MyRecords } from "../records.ts";
import { FOLLOW_OPEN, followsOn, readAsk, withBefore, type Asked } from "./ask.ts";
import { calendarCards } from "./calendar.ts";
import { careCards } from "./care.ts";
import { unread } from "./format.ts";
import { detailCards, myHorseCards } from "./horses.ts";
import { moneyCards } from "./money.ts";
import { goalCards, rideCards } from "./rides.ts";
import type { Ctx } from "./scope.ts";
import { stockCards, tagsIn } from "./stock.ts";
import { unknownWords } from "./unknown.ts";
import { vitalsCards } from "./vitals.ts";
import { VOCABULARY, type Subject } from "./words.ts";
import { worried } from "./worry.ts";

const COMMON = VOCABULARY.filter((w) => !w.includes(" "));
const ONE_BY_SEX = /\b(?:my|the) (mare|gelding|stallion|stud|colt|filly)(?:'s)?\b/i;
const PERSON = /\b(?:he|she|him|her|his|hers)\b/i;

const BUILD: Record<Subject, (ctx: Ctx) => Card[]> = {
  care: careCards, calendar: (ctx) => (ctx.asked.topics.length ? [] : calendarCards(ctx)), money: moneyCards, vitals: vitalsCards,
  rides: rideCards, goals: goalCards, stock: stockCards, horses: myHorseCards, details: detailCards,
};

function namedIn(message: string, records: MyRecords) {
  const found = horsesIn(message, records.horses.rows, COMMON);
  const horses = [...new Set([...found.found.map((f) => f.horse), ...found.unclear.flatMap((u) => (u.horses.length > 1 ? u.horses : []))])];
  const spans: Span[] = [...found.found, ...found.unclear];
  // One horse whose name is also an everyday word, used in a way that could be either.
  return { horses, spans, doubt: found.unclear.some((u) => u.horses.length === 1) };
}

export function cardsFor(message: string, records: MyRecords, today: string, tz: string, before = "", emergency: readonly string[] = []): Card[] | null {
  if (worried(message, emergency)) return null;
  if (records.horses.failed) {
    return [{ id: "horses-unread", words: [], asks: "Any question about my records", text: unread("horse records"), href: "/horses/manage", about: "horses" }];
  }
  const now = namedIn(message, records), first = readAsk(message, today);
  const follows = before !== "" && followsOn(message, first, now.horses.length > 0) && !worried(before, emergency);
  const prior = follows ? namedIn(before, records) : null;
  const asked: Asked = follows ? withBefore(first, readAsk(before, today), FOLLOW_OPEN.test(message)) : first;
  // A word no card knows may be a horse that is not theirs, or a detail no card answers.
  const unknown = [unknownWords(message, now.spans, first, records), prior && !now.horses.length ? unknownWords(before, prior.spans, readAsk(before, today), records) : null];
  if (unknown.some((u) => u === "name")) return null;
  if (unknown.some((u) => u === "word") || asked.unreadable || now.doubt || (prior?.doubt && !now.horses.length)) return [];
  if (asked.numbers.length && !(asked.subjects.includes("stock") && asked.numbers.length <= tagsIn(message, records.stock?.rows ?? []).length)) return [];
  // "my mare" is one horse: the only one of that sex, or no card at all.
  const sex = ONE_BY_SEX.exec(message)?.[1]?.toLowerCase().replace("stud", "stallion");
  const ofSex = sex && asked.subjects.some((s) => s === "care" || s === "details" || s === "vitals" || s === "rides") ? records.horses.rows.filter((h) => h.sex === sex) : null;
  const sure = ofSex?.length === 1 && records.horses.rows.every((h) => h.sex && h.sex !== "unknown");
  if (ofSex && !now.horses.length && !sure) return [];
  const chosen = now.horses.length ? now.horses : ofSex && sure ? ofSex : prior?.horses ?? [];
  const named = chosen.length > 0, horses = named ? chosen : records.horses.rows;
  if (!named && horses.length > 1 && PERSON.test(message)) return [];
  // "When is it due?" with nothing before it to say what "it" is.
  if (!prior && !named && !asked.topics.length && /\bit\b/i.test(message) && !/\bit (?:been|is)\b/i.test(message)) return [];
  const ctx: Ctx = { records, asked, today, tz, message: follows ? `${message} ${asked.topics.length ? "" : before}` : message, horses, named };
  // With no horse on the list, only the parts that need none can answer.
  // "Number 42" on the stock list is stock, whatever else "runs" could mean.
  const tagged = asked.subjects.includes("stock") && tagsIn(message, records.stock?.rows ?? []).length > 0;
  const subjects = (tagged ? ["stock" as const] : asked.subjects).filter((s) => horses.length || !["care", "details", "vitals"].includes(s));
  return subjects.flatMap((s) => BUILD[s](ctx));
}
